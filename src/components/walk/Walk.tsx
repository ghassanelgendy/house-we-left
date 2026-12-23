"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  /** Deep-linked room key from ?room=... */
  initialRoomKey?: string | null;
  /** Called when the active room changes so the URL can stay in sync. */
  onRoomChange?: (roomKey: string | null) => void;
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

/** How long the "no longer in this house" sentence stays on screen. */
const NOTICE_MS = 8000;

/** Whether the member is still in the house and has a version to walk. */
function walkable(house: House, versions: { memberId: string }[], id: string): boolean {
  return house.members.some((m) => m.id === id) && versions.some((v) => v.memberId === id);
}

export function Walk({
  house, store, locale, localize, children, panel, memberId, canDelete = NOBODY, onChanged, initialRoomKey = null, onRoomChange,
}: WalkProps) {
  const t = useT();
  const audio = useWalkAudio();
  const media = usePinMedia(house, store);

  // Every version in one frame (aligned on the front door), so a switch of
  // person moves walls and nothing else.
  const versions = useMemo(() => alignedVersions(house), [house]);
  const initialVersion = useMemo(() => {
    const owners = new Set(house.members.filter((m) => m.role === "owner").map((m) => m.id));
    const def = versions.find((v) => owners.has(v.memberId)) ?? versions[0] ?? null;
    if (initialRoomKey) {
      if (def?.plan.rooms.some((r) => r.key === initialRoomKey)) return def;
      const withRoom = versions.find((v) => v.plan.rooms.some((r) => r.key === initialRoomKey));
      if (withRoom) return withRoom;
    }
    return def;
  }, [house.members, versions, initialRoomKey]);
  const initialRoom = useMemo(
    () => (initialRoomKey ? initialVersion?.plan.rooms.find((r) => r.key === initialRoomKey) ?? null : null),
    [initialVersion, initialRoomKey],
  );
  const [personId, setPersonId] = useState<string | null>(() => initialVersion?.memberId ?? null);
  const plan = useMemo(() => versions.find((v) => v.memberId === personId)?.plan ?? null, [versions, personId]);
  const [morph, setMorph] = useState<Morph | null>(null);
  const frame = useRef(0);
  /** The button that carries the walk on: start, next room, finish or back to the start. */
  const onward = useRef<HTMLButtonElement>(null);
  const stepped = useRef(false);
  const order = useMemo(() => (plan ? walkOrder(plan) : []), [plan]);
  const rooms = useMemo(() => new Map((plan?.rooms ?? []).map((r) => [r.key, r])), [plan]);

  const [currentKey, setCurrentKey] = useState<string | null>(() => (initialRoom ? initialRoom.key : null));
  const [visited, setVisited] = useState<string[]>(() => (initialRoom ? [initialRoom.key] : []));
  const [marker, setMarker] = useState<Point | null>(() => (initialRoom ? centre(initialRoom) : null));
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

  /*
   * A re-read can drop the person being viewed (the owner removed them). The
   * walk then shows the visitor's own version, or the owner's, stays in the
   * same room when that version has it (or goes back to the start), and
   * says so politely.
   */
  const [shownHouse, setShownHouse] = useState(house);
  const [notice, setNotice] = useState("");
  const [fellBack, setFellBack] = useState(0);
  if (house !== shownHouse) {
    setShownHouse(house);
    if (personId === null ? versions.length > 0 : !walkable(house, versions, personId)) {
      const owners = new Set(house.members.filter((m) => m.role === "owner").map((m) => m.id));
      const other =
        versions.find((v) => v.memberId === memberId && walkable(house, versions, v.memberId))
        ?? versions.find((v) => owners.has(v.memberId))
        ?? versions.find((v) => walkable(house, versions, v.memberId))
        ?? null;
      const room = currentKey ? other?.plan.rooms.find((r) => r.key === currentKey) : undefined;
      setPersonId(other?.memberId ?? null);
      setMorph(null);
      setGlideMs(0);
      setFellBack((n) => n + 1);
      if (room) {
        setMarker(centre(room));
      } else {
        setCurrentKey(null);
        setVisited([]);
        setMarker(null);
        setFinished(false);
      }
      if (personId !== null && !house.members.some((m) => m.id === personId)) {
        const gone =
          (locale === "ar" ? localize?.memberName?.[personId] : undefined)
          || shownHouse.members.find((m) => m.id === personId)?.displayName
          || t("walk.unknownMember");
        setNotice(other
          ? t("walk.personGone", { name: gone, other: names.member(other.memberId) })
          : t("walk.personGoneNoPlan", { name: gone }));
      }
    }
  }
  // Glides and wall moves still under way belonged to the person who left; stopped before the next paint.
  useLayoutEffect(() => {
    if (fellBack === 0) return;
    clearTimers();
    window.cancelAnimationFrame(frame.current);
  }, [fellBack, clearTimers]);
  // Emptied after a while, so the same sentence is read out again if it happens again.
  useEffect(() => {
    if (notice === "") return;
    const id = window.setTimeout(() => setNotice(""), NOTICE_MS);
    return () => window.clearTimeout(id);
  }, [notice, fellBack]);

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
    onRoomChange?.(key);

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
    setNotice("");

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
    stepped.current = true;
    setNotice("");
    clearTimers();
    stopMorph();
    audio.pause();
    setCurrentKey(null);
    setVisited([]);
    setMarker(null);
    setFinished(false);
    onRoomChange?.(null);
  };

  const finish = () => {
    stepped.current = true;
    audio.pause();
    setFinished(true);
  };

  /** Moves to a room from the walk's own buttons, which may go away once it is reached. */
  const stepTo = (key: string | undefined) => {
    if (!key) return;
    stepped.current = true;
    goTo(key);
  };
  // A button that was pressed and is now gone or off hands the focus to the one that carries on.
  useEffect(() => {
    if (!stepped.current) return;
    stepped.current = false;
    const held = document.activeElement;
    if (!held || held === document.body || held.matches(":disabled")) onward.current?.focus({ preventScroll: true });
  }, [currentKey, finished]);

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
      <div className="split-stage" data-tour="plan" style={{ "--marker-ms": `${glideMs}ms` } as CSSProperties}>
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
        <p role="status" className={notice ? styles.notice : "visually-hidden"}>
          <bdi>{notice}</bdi>
        </p>
        {/* Always on the page, so a screen reader hears each room as the walk reaches it. */}
        <p role="status" className="visually-hidden">
          {plan && currentKey !== null && !finished ? (
            <bdi>
              {names.roomByKey(currentKey)}. {t("walk.asPerson", { name: versionOwner })}
              {remembered ? `. ${t("walk.progress", { n: index + 1, total: order.length })}` : null}
            </bdi>
          ) : null}
        </p>
        {!plan ? (
          <p>{t("walk.noPlan")}</p>
        ) : finished ? (
          <section className={styles.block}>
            <h2 className={styles.roomName}>{t("walk.endTitle")}</h2>
            <p>{t("walk.endBody")}</p>
            <p>
              <button ref={onward} type="button" className="text-button" onClick={restart}>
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
              <button ref={onward} type="button" className="action" onClick={() => stepTo(order[0])}>
                {t("walk.start")}
              </button>
            </p>
            <p>{t("walk.intro")}</p>
          </section>
        ) : (
          <>
            {people}
            <nav className={styles.controls} aria-label={t("walk.controls")}>
              <p className={styles.progress}>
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
                  <button ref={onward} type="button" className="action" onClick={() => stepTo(order[index + 1])}>
                    {t("walk.next")}
                  </button>
                ) : (
                  <button ref={onward} type="button" className="action" onClick={finish}>
                    {t("walk.finish")}
                  </button>
                )}
                <button
                  type="button"
                  className="text-button"
                  disabled={index <= 0}
                  onClick={() => stepTo(order[index - 1])}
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
            <PinList key={currentKey ?? "start"} pins={strays} onDeleted={() => void onChanged?.()} {...shared} />
          </section>
        ) : null}
        </div>
      </div>
    </div>
  );
}
