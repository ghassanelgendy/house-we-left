"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { useNames } from "@/components/house/names";
import type { Localize, PanelProps } from "@/components/house/names";
import { PlanView } from "@/components/plan/PlanView";
import { centre } from "@/lib/geometry/rect";
import { interpolate } from "@/lib/plan/align";
import { memberColor } from "@/lib/plan/colors";
import { alignedVersions } from "@/lib/plan/diff";
import type { House, Locale, Pin, Plan } from "@/lib/plan/types";
import { walkOrder, walkPath } from "@/lib/plan/walk";
import type { HouseStore } from "@/lib/store/types";
import { PersonSwitch } from "./PersonSwitch";
import { PinList } from "@/components/pins/PinList";
import { RoomPanel, usePinMedia } from "./RoomPanel";
import { useWalkAudio } from "./useWalkAudio";
import styles from "./Walk.module.css";

export type { Localize };

export interface WalkProps {
  house: House;
  store: HouseStore;
  locale: Locale;
  localize?: Localize;
  /** Rendered at the top of the reading column (title, tabs). */
  children?: ReactNode;
  panel?: PanelProps;
  /** The member this visitor acts as; adds memories in their name. */
  memberId?: string | null;
  /** Which memories this visitor may delete. None when omitted. */
  canDelete?: (pin: Pin) => boolean;
  /** Called after a memory is added or deleted, so the owner can read the house again. */
  onChanged?: () => void | Promise<void>;
}

const NOBODY = () => false;

type Point = { x: number; y: number };

/** Glide speed and its limits per stretch between two waypoints. */
const MS_PER_UNIT = 110;
const MIN_MS = 140;
const MAX_MS = 700;
/** How long the walls take to move from one person's version to another's. */
const MORPH_MS = 700;

/** The plan part of the way between two versions, while the walls are moving. */
interface Morph {
  plan: Plan;
  /** 0..1, eased. */
  k: number;
  /** Rooms both versions have; the others fade out before halfway or in after it. */
  both: Set<string>;
}

const easeInOut = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2);

export function Walk({
  house, store, locale, localize, children, panel, memberId, canDelete = NOBODY, onChanged,
}: WalkProps) {
  const t = useT();
  const audio = useWalkAudio();
  const media = usePinMedia(house, store);

  // Every version in one frame (aligned on the front door), so a switch of
  // person moves walls and nothing else.
  const versions = useMemo(() => alignedVersions(house), [house]);
  const [personId, setPersonId] = useState<string | null>(() => {
    const owners = new Set(house.members.filter((m) => m.role === "owner").map((m) => m.id));
    return (versions.find((v) => owners.has(v.memberId)) ?? versions[0])?.memberId ?? null;
  });
  const plan = useMemo(() => versions.find((v) => v.memberId === personId)?.plan ?? null, [versions, personId]);
  const [morph, setMorph] = useState<Morph | null>(null);
  const frame = useRef(0);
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
  const stopMorph = useCallback(() => {
    window.cancelAnimationFrame(frame.current);
    setMorph(null);
  }, []);
  useEffect(() => () => window.cancelAnimationFrame(frame.current), []);

  const names = useNames(house, locale, localize);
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
    stopMorph();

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

  /**
   * Shows the house as another relative drew it. The room the visitor stands
   * in and any recording that is playing are left alone; the walls move from
   * the plan now on screen to the new one, and the marker goes with its room.
   * When the new version has no such room, the marker stays where it was.
   */
  const switchPerson = (memberId: string) => {
    const next = versions.find((v) => v.memberId === memberId)?.plan;
    if (!next || !plan || memberId === personId) return;
    clearTimers();
    window.cancelAnimationFrame(frame.current);
    const from = morph?.plan ?? plan;
    const startAt = marker;
    const nextRoom = currentKey ? next.rooms.find((r) => r.key === currentKey) : undefined;
    const endAt = nextRoom ? centre(nextRoom) : startAt;
    setPersonId(memberId);
    setGlideMs(0);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMorph(null);
      setMarker(endAt);
      return;
    }
    const nextKeys = new Set(next.rooms.map((r) => r.key));
    const both = new Set(from.rooms.map((r) => r.key).filter((k) => nextKeys.has(k)));
    let began = 0;
    const step = (now: number) => {
      if (began === 0) began = now;
      const raw = Math.min((now - began) / MORPH_MS, 1);
      if (raw >= 1) {
        setMorph(null);
        setMarker(endAt);
        return;
      }
      const k = easeInOut(raw);
      setMorph({ plan: interpolate(from, next, k), k, both });
      if (startAt && endAt) {
        setMarker({ x: startAt.x + (endAt.x - startAt.x) * k, y: startAt.y + (endAt.y - startAt.y) * k });
      }
      frame.current = window.requestAnimationFrame(step);
    };
    setMorph({ plan: from, k: 0, both });
    frame.current = window.requestAnimationFrame(step);
  };

  const restart = () => {
    clearTimers();
    stopMorph();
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
  /** False when the visitor stands in a room this person's version does not have. */
  const remembered = currentKey !== null && rooms.has(currentKey);
  const roomPins = house.pins.filter((p) => p.roomKey === currentKey);
  const strays = house.pins.filter((p) => !rooms.has(p.roomKey) && p.roomKey !== currentKey);
  const versionOwner = personId ? names.member(personId) : t("walk.unknownMember");
  const shared = {
    house, store, locale, media, audio, canDelete, onPlay: playPin, pinText: names.pinText, memberName: names.member,
  };
  const roomOpacity = morph
    ? (key: string) => (morph.both.has(key) ? 1 : morph.k < 0.5 ? 1 - morph.k * 2 : morph.k * 2 - 1)
    : undefined;
  const people = (
    <PersonSwitch
      house={house}
      memberIds={versions.map((v) => v.memberId)}
      currentId={personId}
      onSwitch={switchPerson}
      memberName={names.member}
    />
  );

  return (
    <div className="split">
      <div className="split-stage" style={{ "--marker-ms": `${glideMs}ms` } as CSSProperties}>
        {plan ? (
          <PlanView
            plan={morph?.plan ?? plan}
            pins={house.pins}
            selectedKey={currentKey}
            visitedKeys={visited}
            marker={marker}
            onRoomTap={goTo}
            locale={locale}
            roomLabel={names.room}
            pinColor={pinColor}
            roomOpacity={roomOpacity}
          />
        ) : null}
      </div>

      <div className="split-column" data-walking={currentKey !== null && !finished ? "true" : undefined}>
        {children}

        <div {...panel}>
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
        ) : currentKey === null ? (
          <section className={styles.block}>
            <h2 className={styles.roomName} aria-live="polite">
              <bdi>{t("walk.versionOf", { name: versionOwner })}</bdi>
            </h2>
            {people}
            <p>
              <button type="button" className="action" onClick={() => order[0] && goTo(order[0])}>
                {t("walk.start")}
              </button>
            </p>
            <p>{t("walk.intro")}</p>
          </section>
        ) : (
          <>
            {people}
            <nav className={styles.controls} aria-label={t("walk.controls")}>
              <p className={styles.progress} aria-live="polite">
                <bdi>{t("walk.asPerson", { name: versionOwner })}</bdi>
                {remembered ? ` · ${t("walk.progress", { n: index + 1, total: order.length })}` : null}
              </p>
              {remembered ? null : (
                <p className={styles.absent} role="status">
                  <bdi>{t("walk.notRemembered", { name: versionOwner })}</bdi>
                </p>
              )}
              <div className={styles.buttons}>
                {index < order.length - 1 && order.length > 0 ? (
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
            <RoomPanel
              key={currentKey}
              name={names.roomByKey(currentKey)}
              roomKey={currentKey}
              pins={roomPins}
              memberId={memberId}
              onChanged={onChanged}
              {...shared}
            />
          </>
        )}

        {plan && strays.length > 0 ? (
          <section className={styles.tray}>
            <h2 className={styles.trayTitle}>{t("walk.trayTitle")}</h2>
            <p className={styles.note}>
              <bdi>{t("walk.trayBody", { name: versionOwner })}</bdi>
            </p>
            <PinList pins={strays} onDeleted={() => void onChanged?.()} {...shared} />
          </section>
        ) : null}
        </div>
      </div>
    </div>
  );
}
