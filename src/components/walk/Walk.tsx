"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import { centre } from "@/lib/geometry/rect";
import { memberColor } from "@/lib/plan/colors";
import type { House, Locale, Pin, Room } from "@/lib/plan/types";
import { walkOrder, walkPath } from "@/lib/plan/walk";
import type { HouseStore } from "@/lib/store/types";
import { PinEntries, RoomPanel, usePinMedia } from "./RoomPanel";
import { useWalkAudio } from "./useWalkAudio";
import styles from "./Walk.module.css";

/** Arabic wording for content that is stored in one language (the demo house). */
export interface Localize {
  /** By room key. */
  roomName?: Record<string, string>;
  /** By pin id. */
  pinText?: Record<string, string>;
}

export interface WalkProps {
  house: House;
  store: HouseStore;
  locale: Locale;
  localize?: Localize;
  /** Rendered at the top of the reading column (title, tabs). */
  children?: ReactNode;
}

type Point = { x: number; y: number };

/** Glide speed and its limits per stretch between two waypoints. */
const MS_PER_UNIT = 110;
const MIN_MS = 140;
const MAX_MS = 700;

export function Walk({ house, store, locale, localize, children }: WalkProps) {
  const t = useT();
  const audio = useWalkAudio();
  const media = usePinMedia(house, store);

  const version = useMemo(() => {
    const owners = new Set(house.members.filter((m) => m.role === "owner").map((m) => m.id));
    return house.versions.find((v) => owners.has(v.memberId)) ?? house.versions[0] ?? null;
  }, [house]);
  const plan = version?.plan ?? null;
  const order = useMemo(() => (plan ? walkOrder(plan) : []), [plan]);
  const rooms = useMemo(() => new Map((plan?.rooms ?? []).map((r) => [r.key, r])), [plan]);

  const [currentKey, setCurrentKey] = useState<string | null>(null);
  const [visited, setVisited] = useState<string[]>([]);
  const [marker, setMarker] = useState<Point | null>(null);
  const [glideMs, setGlideMs] = useState(0);
  const [finished, setFinished] = useState(false);
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  }, []);
  useEffect(() => clearTimers, [clearTimers]);

  const arabic = locale === "ar";
  const roomName = useCallback(
    (room: Room) => (arabic && localize?.roomName?.[room.key]) || room.name,
    [arabic, localize],
  );
  const pinText = useCallback(
    (pin: Pin) => (arabic && localize?.pinText?.[pin.id]) || pin.text,
    [arabic, localize],
  );
  const pinColor = useCallback((pin: Pin) => memberColor(house, pin.memberId), [house]);

  /** Runs inside a tap, so the browser lets the sound start. */
  const playPin = (pin: Pin) => {
    const found = media[pin.id];
    if (found?.status === "ready") audio.play(found.url, pin.id);
    else if (found?.status === "missing") audio.play(null, pin.id);
    else audio.pause();
  };

  const goTo = (key: string) => {
    const room = rooms.get(key);
    if (!plan || !room) return;
    clearTimers();

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = marker;
    const path = from && currentKey && currentKey !== key && !still ? walkPath(plan, currentKey, key).slice(1) : [];
    const stops = path.length > 0 ? path : [centre(room)];
    let wait = 0;
    let last = from;
    for (const stop of stops) {
      const ms =
        last && !still
          ? Math.min(Math.max(Math.hypot(stop.x - last.x, stop.y - last.y) * MS_PER_UNIT, MIN_MS), MAX_MS)
          : 0;
      const move = () => {
        setGlideMs(ms);
        setMarker(stop);
      };
      if (wait === 0) move();
      else timers.current.push(window.setTimeout(move, wait));
      wait += Math.max(ms, 1);
      last = stop;
    }

    setCurrentKey(key);
    setFinished(false);
    setVisited((keys) => (keys.includes(key) ? keys : [...keys, key]));

    const voice = house.pins.find((p) => p.roomKey === key && p.kind === "voice");
    if (voice) playPin(voice);
    else audio.pause();
  };

  const restart = () => {
    clearTimers();
    audio.pause();
    setCurrentKey(null);
    setVisited([]);
    setMarker(null);
    setFinished(false);
  };

  const finish = () => {
    audio.pause();
    setFinished(true);
  };

  const index = currentKey ? order.indexOf(currentKey) : -1;
  const room = currentKey ? rooms.get(currentKey) ?? null : null;
  const roomPins = house.pins.filter((p) => p.roomKey === currentKey);
  const strays = house.pins.filter((p) => !rooms.has(p.roomKey));
  const versionOwner = house.members.find((m) => m.id === version?.memberId)?.displayName ?? t("walk.unknownMember");
  const shared = { house, media, audio, onPlay: playPin, pinText };

  return (
    <div className="split">
      <div className="split-stage" style={{ "--marker-ms": `${glideMs}ms` } as CSSProperties}>
        {plan ? (
          <PlanView
            plan={plan}
            pins={house.pins}
            selectedKey={currentKey}
            visitedKeys={visited}
            marker={marker}
            onRoomTap={goTo}
            locale={locale}
            roomLabel={roomName}
            pinColor={pinColor}
          />
        ) : null}
      </div>

      <div className="split-column">
        {children}

        {!plan ? (
          <p>{t("walk.noPlan")}</p>
        ) : finished ? (
          <section className={styles.block}>
            <h2 className={styles.roomName}>{t("walk.endTitle")}</h2>
            <p>{t("walk.endBody")}</p>
            <p>
              <button type="button" className="text-button" onClick={restart}>
                {t("walk.backToStart")}
              </button>
            </p>
          </section>
        ) : room === null ? (
          <section className={styles.block}>
            <h2 className={styles.roomName}>
              <bdi>{t("walk.versionOf", { name: versionOwner })}</bdi>
            </h2>
            <p>
              <button type="button" className="action" onClick={() => order[0] && goTo(order[0])}>
                {t("walk.start")}
              </button>
            </p>
            <p>{t("walk.intro")}</p>
          </section>
        ) : (
          <>
            <nav className={styles.controls} aria-label={t("walk.controls")}>
              <p className={styles.progress} aria-live="polite">
                {t("walk.progress", { n: index + 1, total: order.length })}
              </p>
              <div className={styles.buttons}>
                {index < order.length - 1 ? (
                  <button type="button" className="action" onClick={() => goTo(order[index + 1] as string)}>
                    {t("walk.next")}
                  </button>
                ) : (
                  <button type="button" className="action" onClick={finish}>
                    {t("walk.finish")}
                  </button>
                )}
                <button
                  type="button"
                  className="text-button"
                  disabled={index <= 0}
                  onClick={() => goTo(order[index - 1] as string)}
                >
                  {t("walk.previous")}
                </button>
              </div>
            </nav>
            <div aria-live="polite">
              <RoomPanel name={roomName(room)} pins={roomPins} {...shared} />
            </div>
          </>
        )}

        {plan && strays.length > 0 ? (
          <section className={styles.tray}>
            <h2 className={styles.trayTitle}>{t("walk.trayTitle")}</h2>
            <p className={styles.note}>
              <bdi>{t("walk.trayBody", { name: versionOwner })}</bdi>
            </p>
            <PinEntries pins={strays} {...shared} />
          </section>
        ) : null}
      </div>
    </div>
  );
}
