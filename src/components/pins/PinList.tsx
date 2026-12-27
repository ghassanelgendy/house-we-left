"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { WalkAudio } from "@/components/walk/useWalkAudio";
import { translate } from "@/lib/i18n";
import { formatDuration } from "@/lib/media/recordingType";
import { memberColor } from "@/lib/plan/colors";
import type { House, Locale, Pin } from "@/lib/plan/types";
import type { HouseStore } from "@/lib/store/types";
import type { PinMediaMap } from "./usePinMedia";
import { useReadAloud } from "./useReadAloud";
import styles from "./Pins.module.css";

export interface PinListProps {
  pins: Pin[];
  house: House;
  store: HouseStore;
  /** Which pins this visitor may delete; a read-only store allows none whatever this says. */
  canDelete: (pin: Pin) => boolean;
  onDeleted: (id: string) => void;
  locale: Locale;
  media: PinMediaMap;
  audio: WalkAudio;
  /** Called from the Play button's tap; the owner starts the sound. */
  onPlay: (pin: Pin) => void;
  pinText?: (pin: Pin) => string;
  /** Display name for a member id, already localised; the stored name when omitted. */
  memberName?: (memberId: string) => string;
}

/** The memories of a room: who left each one, the photo or the recording, and the words. */
export function PinList({
  pins, house, store, canDelete, onDeleted, locale, media, audio, onPlay, pinText, memberName,
}: PinListProps) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const aloud = useReadAloud();
  /** Memories deleted a moment ago: gone from the list at once, back if the server refuses. */
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const keepButton = useRef<HTMLButtonElement | null>(null);
  const deleteButtons = useRef(new Map<string, HTMLButtonElement>());
  const returnFocus = useRef<string | null>(null);

  useEffect(() => {
    if (confirming) keepButton.current?.focus();
  }, [confirming]);
  useEffect(() => {
    if (confirming !== null || returnFocus.current === null) return;
    deleteButtons.current.get(returnFocus.current)?.focus();
    returnFocus.current = null;
  }, [confirming]);

  const mayDelete = (pin: Pin) => !store.readOnly && canDelete(pin);

  const remove = async (pin: Pin) => {
    setFailed(null);
    if (audio.currentKey === pin.id) audio.pause();
    // The memory leaves the list now; the server catches up in the background.
    setGone((old) => new Set(old).add(pin.id));
    setConfirming(null);
    try {
      await store.deletePin(house.id, pin.id);
      onDeleted(pin.id);
    } catch {
      setGone((old) => {
        const next = new Set(old);
        next.delete(pin.id);
        return next;
      });
      setFailed(pin.id);
    }
  };

  /** The example house's "photos" are drawings, and say so. */
  const demo = store.mode === "demo";
  /** Its words exist in English and Arabic only, whatever language the page is in. */
  const spoken: Locale = demo ? "en" : locale;

  return (
    <ul className={styles.pins}>
      {pins.filter((pin) => !gone.has(pin.id)).map((pin) => {
        const author =
          memberName?.(pin.memberId) ??
          house.members.find((m) => m.id === pin.memberId)?.displayName ?? t("walk.unknownMember");
        const text = pinText?.(pin) ?? pin.text;
        const found = media[pin.id];
        const mine = audio.currentKey === pin.id;
        const playing = mine && audio.state === "playing";
        const total = (mine && audio.progress.duration) || pin.durationSec || 0;
        const kind = pin.kind === "voice" ? "walk.kindVoice" : pin.kind === "photo" ? (demo ? "walk.kindPhotoDemo" : "walk.kindPhoto") : "walk.kindText";
        const asking = confirming === pin.id;
        /** The device's own voice, for a memory that has no recording to play. */
        const readAloud = aloud.available(text, spoken) ? (
          <>
            <button
              type="button"
              className="action-secondary"
              onClick={() => {
                if (aloud.reading === pin.id) return aloud.stop();
                audio.pause();
                aloud.read(pin.id, text, spoken);
              }}
            >
              {t(aloud.reading === pin.id ? "walk.readStop" : "walk.readAloud")}
            </button>
            <p className={styles.voiceCardNote}><bdi>{t("walk.readNote", { name: author })}</bdi></p>
          </>
        ) : null;
        return (
          <li key={pin.id} className={styles.pin}>
            <p className={styles.byline}>
              <svg className={styles.chip} viewBox="0 0 16 16" aria-hidden="true">
                <rect width="16" height="16" />
                <circle cx="8" cy="8" r="4.5" fill={memberColor(house, pin.memberId)} />
              </svg>
              <span>
                <bdi>{author}</bdi>
                {" · "}
                {t(kind)}
                {pin.kind === "voice" && pin.durationSec ? ` · ${formatDuration(pin.durationSec)}` : ""}
              </span>
            </p>

            {pin.kind === "photo" && found?.status === "ready" ? (
              // Media URLs come from the store (bundled file, blob or signed URL), so next/image does not apply.
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.photo} src={found.url} alt={text || t(demo ? "walk.photoAltDemo" : "walk.photoAlt", { name: author })} />
            ) : null}
            {pin.kind === "photo" && found && found.status !== "ready" ? (
              <p className={styles.note}>{t(found.status === "missing" ? "walk.photoPending" : "walk.photoError")}</p>
            ) : null}

            {text ? (
              <p className={pin.kind === "text" ? styles.memory : styles.caption} dir="auto">
                {text}
              </p>
            ) : null}

            {demo && pin.kind === "text" && readAloud ? <div className={styles.read}>{readAloud}</div> : null}

            {pin.kind === "voice" && found?.status === "ready" ? (
              <div className={styles.player}>
                <button
                  type="button"
                  className="action"
                  aria-label={t(playing ? "walk.pauseAria" : "walk.playAria", { name: author })}
                  onClick={() => {
                    aloud.stop();
                    if (playing) audio.pause();
                    else onPlay(pin);
                  }}
                >
                  {t(playing ? "walk.pause" : "walk.play")}
                </button>
                <span className={styles.time}>
                  {mine && audio.progress.current > 0 ? `${formatDuration(audio.progress.current)} / ` : ""}
                  {total > 0 ? formatDuration(total) : ""}
                </span>
                {mine && total > 0 ? (
                  <span className={styles.track} aria-hidden="true">
                    <span
                      className={styles.played}
                      style={{ transform: `scaleX(${Math.min(audio.progress.current / total, 1)})` }}
                    />
                  </span>
                ) : null}
              </div>
            ) : null}
            {pin.kind === "voice" && found?.status === "ready" && mine && audio.state === "blocked" ? (
              <p className={styles.note} role="status">{t("walk.blocked")}</p>
            ) : null}
            {pin.kind === "voice" &&
            (found?.status === "error" || (found?.status === "ready" && mine && audio.state === "error")) ? (
              <p className={styles.note} role="status">{t("walk.audioError")}</p>
            ) : null}
            {pin.kind === "voice" && found?.status === "missing" ? (
              <div
                className={styles.voiceCard}
                style={{ "--speaker-color": memberColor(house, pin.memberId) } as CSSProperties}
              >
                <div className={styles.voiceCardHeader}>
                  <svg className={styles.voiceCardIcon} viewBox="0 0 16 16" aria-hidden="true">
                    <rect x="6" y="2" width="4" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                    <path d="M4 7.5a4 4 0 0 0 8 0M8 11.5V14M6 14h4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                  <span className={styles.voiceCardSpeaker}>
                    <bdi>{author}</bdi>
                  </span>
                  {pin.durationSec ? (
                    <span className={styles.time}>{formatDuration(pin.durationSec)}</span>
                  ) : null}
                </div>
                <p className={styles.voiceCardNote}>{t("walk.pending")}</p>
                {readAloud}
              </div>
            ) : null}

            {mayDelete(pin) && !asking ? (
              <button
                ref={(el) => {
                  if (el) deleteButtons.current.set(pin.id, el);
                  else deleteButtons.current.delete(pin.id);
                }}
                type="button"
                className={`text-button ${styles.delete}`}
                aria-label={t("pins.deleteAria", { name: author })}
                onClick={() => {
                  setFailed(null);
                  setConfirming(pin.id);
                }}
              >
                {t("pins.delete")}
              </button>
            ) : null}
            {mayDelete(pin) && asking ? (
              <div className={styles.confirm} role="group" aria-label={t("pins.confirmDelete")}>
                <p>{t("pins.confirmDelete")}</p>
                <div className={styles.row}>
                  <button
                    type="button"
                    className="action"
                    onClick={() => void remove(pin)}
                  >
                    {t("pins.confirmYes")}
                  </button>
                  <button
                    ref={keepButton}
                    type="button"
                    className="text-button"
                    onClick={() => {
                      returnFocus.current = pin.id;
                      setConfirming(null);
                      setFailed(null);
                    }}
                  >
                    {t("pins.confirmNo")}
                  </button>
                </div>
              </div>
            ) : null}
            {failed === pin.id ? <p className={styles.error} role="alert">{t("pins.deleteFailed")}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
