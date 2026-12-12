"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { isolate } from "@/components/house/names";
import { translate } from "@/lib/i18n";
import type { House, Locale, NewPin, Pin, PinKind } from "@/lib/plan/types";
import { MAX_PIN_TEXT, randomUuid } from "@/lib/store/localStore";
import { StoreError } from "@/lib/store/types";
import type { HouseStore } from "@/lib/store/types";
import { PhotoPicker } from "./PhotoPicker";
import { pinSpot } from "./spot";
import { VoiceRecorder } from "./VoiceRecorder";
import type { VoiceNote } from "./VoiceRecorder";
import styles from "./Pins.module.css";

export interface AddPinProps {
  house: House;
  roomKey: string;
  store: HouseStore;
  onAdded: (pin: Pin) => void;
  locale: Locale;
  /** Who adds the memory; the store's current member when omitted. */
  memberId?: string | null;
  /** The room's name as the reader sees it, for the heading. */
  roomName?: string;
  initialKind?: PinKind;
  onCancel?: () => void;
}

const KINDS: readonly PinKind[] = ["text", "photo", "voice"];
const MAX_SPEAKER = 60;

type Problem =
  | { field: "text" | "photo" | "voice" | "caption" | "speaker" | "consent"; key: string }
  | { field: "save"; key: string };

function saveErrorKey(e: unknown, mode: HouseStore["mode"]): string {
  if (!(e instanceof StoreError)) return "pins.errorUnknown";
  switch (e.code) {
    case "too_large": return "pins.errorTooLarge";
    case "invalid": return "pins.errorInvalid";
    case "offline": return mode === "cloud" ? "pins.errorOfflineCloud" : "pins.errorOffline";
    case "read_only": return "pins.errorReadOnly";
    case "forbidden": return "pins.errorForbidden";
    case "not_found": return "pins.errorNotFound";
    default: return "pins.errorUnknown";
  }
}

/** The form for one new memory in one room: written, a photo, or a voice note with the speaker's consent. */
export function AddPin({ house, roomKey, store, onAdded, locale, memberId, roomName, initialKind, onCancel }: AddPinProps) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars);
  const uid = useId();
  const ids = {
    heading: `${uid}-h`, kind: `${uid}-k`, text: `${uid}-t`, textCount: `${uid}-tc`, caption: `${uid}-c`,
    speaker: `${uid}-s`, consent: `${uid}-ok`, status: `${uid}-st`, voice: `${uid}-v`,
  };

  const [me, setMe] = useState<string | null>(memberId ?? null);
  useEffect(() => {
    if (memberId) return;
    let live = true;
    store.currentMemberId(house.id).then(
      (id) => { if (live) setMe(id); },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [memberId, store, house.id]);
  const author = memberId ?? me;
  const authorName = house.members.find((m) => m.id === author)?.displayName ?? "";

  const [kind, setKind] = useState<PinKind>(initialKind ?? "text");
  const [text, setText] = useState("");
  const [caption, setCaption] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [voice, setVoice] = useState<VoiceNote | null>(null);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  /**
   * One id for this memory, made once per form and sent with every try: a
   * try that reached the store but whose answer was lost is not saved twice.
   */
  const [pinId] = useState(randomUuid);
  const [problem, setProblem] = useState<Problem | null>(null);
  const speakerName = speaker ?? authorName;

  const heading = useRef<HTMLHeadingElement | null>(null);
  const retryButton = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  /** A message about a field goes away once that field is changed. */
  const settle = (field: Problem["field"]) => setProblem((p) => (p && p.field === field ? null : p));

  const focusField = (field: Problem["field"]) => {
    const target =
      field === "text" ? ids.text
      : field === "caption" ? ids.caption
      : field === "speaker" ? ids.speaker
      : field === "consent" ? ids.consent
      : null;
    if (target) document.getElementById(target)?.focus();
  };

  /** The first thing missing before the memory can be saved, or null. */
  const check = (): Problem | null => {
    if (!author) return { field: "save", key: "pins.errorNoMember" };
    if (kind === "text" && text.trim() === "") return { field: "text", key: "pins.needText" };
    if (kind === "photo" && !photo) return { field: "photo", key: "pins.needPhoto" };
    if (kind === "voice") {
      if (!voice) return { field: "voice", key: "pins.needVoice" };
      if (caption.trim() === "") return { field: "caption", key: "pins.needCaption" };
      if (speakerName.trim() === "") return { field: "speaker", key: "pins.needSpeaker" };
      if (!consent) return { field: "consent", key: "pins.needConsent" };
    }
    return null;
  };

  const save = async () => {
    if (busy) return;
    const missing = check();
    if (missing) {
      setProblem(missing);
      focusField(missing.field);
      return;
    }
    const spot = pinSpot(house.pins.filter((p) => p.roomKey === roomKey).length);
    const pin: NewPin = {
      id: pinId, roomKey, u: spot.u, v: spot.v, memberId: author as string, kind,
      text: (kind === "text" ? text : caption).trim(),
      consent: kind === "voice" ? consent : false,
    };
    let media: Blob | undefined;
    if (kind === "photo" && photo) {
      media = photo;
      pin.mediaType = photo.type;
    }
    if (kind === "voice" && voice) {
      media = voice.blob;
      pin.mediaType = voice.blob.type;
      if (voice.durationSec !== undefined) pin.durationSec = voice.durationSec;
    }
    setBusy(true);
    setProblem(null);
    try {
      const saved = await store.addPin(house.id, pin, media);
      onAdded(saved);
    } catch (e) {
      // Everything typed and recorded stays in the form for another try.
      setBusy(false);
      setProblem({ field: "save", key: saveErrorKey(e, store.mode) });
      window.setTimeout(() => retryButton.current?.focus(), 0);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save();
  };

  const error = (field: Problem["field"]) =>
    problem && problem.field === field ? (
      <p className={styles.error} id={`${uid}-${field}-err`}>{t(problem.key)}</p>
    ) : null;
  const errId = (field: Problem["field"]) => (problem?.field === field ? `${uid}-${field}-err` : undefined);

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate aria-labelledby={ids.heading}>
      <h3 ref={heading} id={ids.heading} className={styles.formTitle} tabIndex={-1} dir="auto">
        {roomName ? t("pins.addTo", { room: roomName }) : t("pins.addTitle")}
      </h3>

      <fieldset className={styles.kinds}>
        <legend className={styles.legend}>{t("pins.kindLegend")}</legend>
        {KINDS.map((k) => (
          <label key={k} className={styles.choice}>
            <input
              className="tick"
              type="radio"
              name={ids.kind}
              value={k}
              checked={kind === k}
              onChange={() => {
                setKind(k);
                setProblem(null);
              }}
            />
            <span>{t(`pins.kind_${k}`)}</span>
          </label>
        ))}
      </fieldset>

      {kind === "text" ? (
        <div className={styles.group}>
          <label htmlFor={ids.text}>{t("pins.textLabel")}</label>
          <textarea
            id={ids.text}
            className={`field ${styles.area}`}
            dir="auto"
            rows={5}
            maxLength={MAX_PIN_TEXT}
            value={text}
            aria-describedby={[ids.textCount, errId("text")].filter(Boolean).join(" ")}
            aria-invalid={problem?.field === "text" || undefined}
            onChange={(e) => {
              setText(e.target.value);
              settle("text");
            }}
          />
          <p id={ids.textCount} className={styles.quiet}>
            {t("pins.counter", { n: text.length, max: MAX_PIN_TEXT })}
          </p>
          {error("text")}
        </div>
      ) : null}

      {/* The pickers stay mounted while hidden, so a photo or recording survives a change of mind. */}
      <div className={styles.group} hidden={kind !== "photo"}>
        <PhotoPicker onChange={(p) => {
          setPhoto(p);
          if (p) settle("photo");
        }} />
        {error("photo")}
      </div>
      <div className={styles.group} hidden={kind !== "voice"}>
        <p id={ids.voice} className={styles.legend}>{t("pins.voiceLegend")}</p>
        <VoiceRecorder onChange={(v) => {
          setVoice(v);
          if (v) settle("voice");
        }} describedBy={ids.voice} />
        {error("voice")}
      </div>

      {kind !== "text" ? (
        <div className={styles.group}>
          <label htmlFor={ids.caption}>{t(kind === "voice" ? "pins.captionVoice" : "pins.captionPhoto")}</label>
          <input
            id={ids.caption}
            className="field"
            type="text"
            dir="auto"
            maxLength={MAX_PIN_TEXT}
            required={kind === "voice"}
            value={caption}
            aria-invalid={problem?.field === "caption" || undefined}
            aria-describedby={errId("caption")}
            onChange={(e) => {
              setCaption(e.target.value);
              settle("caption");
            }}
          />
          {error("caption")}
        </div>
      ) : null}

      {kind === "voice" ? (
        <>
          <div className={styles.group}>
            <label htmlFor={ids.speaker}>{t("pins.speakerLabel")}</label>
            <input
              id={ids.speaker}
              className="field"
              type="text"
              dir="auto"
              autoComplete="off"
              maxLength={MAX_SPEAKER}
              value={speakerName}
              aria-invalid={problem?.field === "speaker" || undefined}
              aria-describedby={errId("speaker")}
              onChange={(e) => {
                setSpeaker(e.target.value);
                settle("speaker");
              }}
            />
            {error("speaker")}
          </div>
          <div className={styles.group}>
            <label className={styles.consent}>
              <input
                id={ids.consent}
                className="tick"
                type="checkbox"
                checked={consent}
                aria-invalid={problem?.field === "consent" || undefined}
                aria-describedby={errId("consent")}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  settle("consent");
                }}
              />
              <span>{t("pins.consent", { name: isolate(speakerName.trim() || t("pins.speakerFallback")) })}</span>
            </label>
            {error("consent")}
          </div>
        </>
      ) : null}

      {problem?.field === "save" ? (
        <div className={styles.problem} role="alert">
          <p>{t(problem.key)}</p>
          <p className={styles.quiet}>{t("pins.keptForRetry")}</p>
          <button ref={retryButton} type="button" className="action" onClick={() => void save()} disabled={busy}>
            {t("pins.retry")}
          </button>
        </div>
      ) : null}

      <div className={styles.row}>
        {problem?.field === "save" ? null : (
          <button type="submit" className="action" disabled={busy}>
            {t(busy ? "pins.saving" : "pins.save")}
          </button>
        )}
        {onCancel ? (
          <button type="button" className="text-button" onClick={onCancel} disabled={busy}>
            {t("pins.cancel")}
          </button>
        ) : null}
      </div>
      <p id={ids.status} className="visually-hidden" role="status" aria-live="polite">
        {busy ? t("pins.saving") : ""}
      </p>
    </form>
  );
}
