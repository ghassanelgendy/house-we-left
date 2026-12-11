"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { memberColor } from "@/lib/plan/colors";
import type { House, Pin } from "@/lib/plan/types";
import { StoreError } from "@/lib/store/types";
import type { HouseStore } from "@/lib/store/types";
import type { WalkAudio } from "./useWalkAudio";
import styles from "./Walk.module.css";

export type PinMedia = { status: "ready"; url: string } | { status: "missing" } | { status: "error" };
/** By pin id. A photo or voice pin with no entry is still being looked up. */
export type PinMediaMap = Record<string, PinMedia>;

/**
 * Resolves every photo and recording up front, so a tap can start sound
 * without waiting. Media the store does not have yet comes back "missing".
 */
export function usePinMedia(house: House, store: HouseStore): PinMediaMap {
  const [media, setMedia] = useState<PinMediaMap>({});
  useEffect(() => {
    let live = true;
    const lookUp = async (pin: Pin): Promise<[string, PinMedia]> => {
      if (!pin.mediaKey) return [pin.id, { status: "missing" }];
      try {
        return [pin.id, { status: "ready", url: await store.mediaUrl(house.id, pin.mediaKey) }];
      } catch (err) {
        const missing = err instanceof StoreError && err.code === "not_found";
        return [pin.id, { status: missing ? "missing" : "error" }];
      }
    };
    void Promise.all(house.pins.filter((p) => p.kind !== "text").map(lookUp)).then((entries) => {
      if (live) setMedia(Object.fromEntries(entries));
    });
    return () => {
      live = false;
    };
  }, [house, store]);
  return media;
}

function clock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export interface PinEntriesProps {
  pins: Pin[];
  house: House;
  media: PinMediaMap;
  audio: WalkAudio;
  /** Called from the Play button's tap; the owner starts the sound. */
  onPlay: (pin: Pin) => void;
  pinText?: (pin: Pin) => string;
  /** Display name for a member id, already localised; the stored name when omitted. */
  memberName?: (memberId: string) => string;
}

export function PinEntries({ pins, house, media, audio, onPlay, pinText, memberName }: PinEntriesProps) {
  const t = useT();
  return (
    <ul className={styles.pins}>
      {pins.map((pin) => {
        const author =
          memberName?.(pin.memberId) ??
          house.members.find((m) => m.id === pin.memberId)?.displayName ?? t("walk.unknownMember");
        const text = pinText?.(pin) ?? pin.text;
        const found = media[pin.id];
        const mine = audio.currentKey === pin.id;
        const playing = mine && audio.state === "playing";
        const total = (mine && audio.progress.duration) || pin.durationSec || 0;
        const kind = pin.kind === "voice" ? "walk.kindVoice" : pin.kind === "photo" ? "walk.kindPhoto" : "walk.kindText";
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
                {pin.kind === "voice" && pin.durationSec ? ` · ${clock(pin.durationSec)}` : ""}
              </span>
            </p>

            {pin.kind === "photo" && found?.status === "ready" ? (
              // Media URLs come from the store (bundled file, blob or signed URL), so next/image does not apply.
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.photo} src={found.url} alt={text || t("walk.photoAlt", { name: author })} />
            ) : null}
            {pin.kind === "photo" && found && found.status !== "ready" ? (
              <p className={styles.note}>{t(found.status === "missing" ? "walk.photoPending" : "walk.photoError")}</p>
            ) : null}

            {text ? (
              <p className={pin.kind === "text" ? styles.memory : styles.caption} dir="auto">
                {text}
              </p>
            ) : null}

            {pin.kind === "voice" && found?.status === "ready" ? (
              <div className={styles.player}>
                <button
                  type="button"
                  className="action"
                  aria-label={t(playing ? "walk.pauseAria" : "walk.playAria", { name: author })}
                  onClick={() => (playing ? audio.pause() : onPlay(pin))}
                >
                  {t(playing ? "walk.pause" : "walk.play")}
                </button>
                <span className={styles.time}>
                  {mine && audio.progress.current > 0 ? `${clock(audio.progress.current)} / ` : ""}
                  {total > 0 ? clock(total) : ""}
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
              <p className={styles.note}>{t("walk.pending")}</p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export interface RoomPanelProps extends PinEntriesProps {
  /** The current room's name, already localised. */
  name: string;
}

/** What the family remembers in the room the visitor is standing in. */
export function RoomPanel({ name, pins, ...rest }: RoomPanelProps) {
  const t = useT();
  return (
    <section className={styles.room}>
      <h2 className={styles.roomName} dir="auto">{name}</h2>
      {pins.length === 0 ? <p className={styles.empty}>{t("walk.emptyRoom")}</p> : <PinEntries pins={pins} {...rest} />}
    </section>
  );
}
