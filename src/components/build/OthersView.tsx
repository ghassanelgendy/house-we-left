"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import type { Names, PanelProps } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { PLAN_SCALE, PlanView } from "@/components/plan/PlanView";
import { adoptChoices } from "@/lib/plan/adopt";
import type { Adoption, AdoptPart } from "@/lib/plan/adopt";
import { alignPlan, alignTransform, bestFlip, unalignRect } from "@/lib/plan/align";
import { memberColor } from "@/lib/plan/colors";
import type { House, Locale, Plan, Room } from "@/lib/plan/types";
import styles from "./OthersView.module.css";
import { listSeparator } from "@/lib/i18n/locales";

/** Press and hold this long on a phone to open the menu. */
const HOLD_MS = 500;
/** A finger that moves further than this while pressing is scrolling, not holding. */
const HOLD_SLOP = 10;

interface Entry {
  /** Everyone who put this room in this very place; the first one is whose colour it wears. */
  memberIds: string[];
  memberId: string;
  /** Their room, in the frame both plans are drawn in here. */
  room: Room;
  /** Whether it would be new to my plan or would move a room I already have. */
  add: boolean;
  /** My room it lands on (their key unless the two rooms are the same place under different keys). */
  into: string;
  /** The room itself, or only the furniture in it. */
  part: AdoptPart;
  result: Adoption;
}

interface Menu { x: number; y: number; entries: Entry[]; rooms: string[] }

/**
 * "See others": my plan with the other relatives' rooms drawn over it. A
 * right-click (or a press and hold on a phone) on a room somebody else
 * remembers offers to take it into MY version: a room I lack is added, a
 * room I place differently moves to where they put it. The same choices are
 * listed under the plan, for keyboard and for anyone who does not find the
 * gesture. Nothing changes until a choice is made.
 */
export function OthersView({ house, memberId, plan, locale, names, header, panel, controls, onAdopt, onChat, onMemories, onEdit }: {
  house: House;
  memberId: string;
  plan: Plan;
  locale: Locale;
  names: Names;
  header: ReactNode;
  panel: PanelProps;
  controls: ReactNode;
  onAdopt: (next: Plan) => void;
  /** Open the chat of a room; absent where the house has no chat. */
  onChat?: (roomKey: string) => void;
  onMemories: (roomKey: string) => void;
  onEdit: () => void;
}) {
  const t = useT();
  const stage = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [said, setSaid] = useState("");
  const hold = useRef<{ timer: number; x: number; y: number; id: number } | null>(null);

  // Everything is drawn in MY plan's own frame (the one the editor shows), so a room taken from
  // someone lands exactly where its outline was drawn. Their plans are lined up on the front
  // door first, then put into my frame.
  const mine = plan;
  const others = useMemo(() => {
    const aligned = alignPlan(plan);
    const back = alignTransform(plan);
    return house.versions
      .filter((v) => v.memberId !== memberId)
      .map((v) => {
        const theirs = bestFlip(alignPlan(v.plan), aligned);
        const rooms = theirs.rooms.map((r) => ({ ...r, ...unalignRect(r, back) }));
        return { memberId: v.memberId, plan: { rooms, openings: [] } as Plan, source: v.plan };
      });
  }, [house.versions, memberId, plan]);
  const ghosts = useMemo(
    () => others.map((o) => ({
      plan: o.plan, color: memberColor(house, o.memberId), label: names.member(o.memberId), visibility: "ghost" as const,
    })),
    [others, house, names],
  );

  /** Every choice others offer my plan, with what taking it would do. */
  const entries = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    for (const o of others) {
      for (const c of adoptChoices(plan, o.source)) {
        const room = o.plan.rooms.find((r) => r.key === c.roomKey);
        if (!room) continue;
        // Relatives who drew the room in the same place are one choice, not one each.
        const twin = out.find((e) => e.part === c.part && e.room.key === room.key && e.room.x === room.x
          && e.room.y === room.y && e.room.w === room.w && e.room.h === room.h);
        if (twin) twin.memberIds.push(o.memberId);
        else out.push({ memberId: o.memberId, memberIds: [o.memberId], room, into: c.into, add: c.add, part: c.part, result: c.result });
      }
    }
    return out;
  }, [others, plan]);

  const closeMenu = () => setMenu(null);

  // Escape, a press elsewhere or a scroll puts the menu away.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-others-menu]")) setMenu(null);
    };
    const away = () => setMenu(null);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", away, true);
    window.addEventListener("resize", away);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("scroll", away, true);
      window.removeEventListener("resize", away);
    };
  }, [menu]);

  const openAt = (clientX: number, clientY: number) => {
    const svg = stage.current?.querySelector("svg");
    const m = svg?.getScreenCTM()?.inverse();
    if (!m) return;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m);
    const x = p.x / PLAN_SCALE;
    const y = p.y / PLAN_SCALE;
    const inside = (r: Room) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const here = entries.filter((e) => inside(e.room));
    // Every room under the pointer, mine or theirs, for the actions that need no choice.
    const keys = new Set<string>();
    for (const r of mine.rooms) if (inside(r)) keys.add(r.key);
    for (const e of here) keys.add(e.into);
    setMenu({ x: clientX, y: clientY, entries: here, rooms: [...keys] });
  };

  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };

  const choose = (e: Entry) => {
    closeMenu();
    if (!e.result.ok) return;
    onAdopt(e.result.plan);
    const name = names.room(e.room);
    setSaid(t(e.part === "furniture" ? "build.othersFurnished" : e.add ? "build.othersAdded" : "build.othersMoved", { room: name, name: e.memberIds.map((id) => names.member(id)).join(", ") }));
  };

  const label = (e: Entry) => t(e.part === "furniture" ? "build.othersFurnitureItem" : e.add ? "build.othersAddItem" : "build.othersUseItem", {
    room: names.room(e.room), name: e.memberIds.map((id) => names.member(id)).join(listSeparator(locale)),
  });
  const why = (e: Entry) => (e.result.ok ? null : t(`build.othersWhy_${e.result.why}`));
  const roomName = (key: string) => names.roomByKey(key);

  const item = (e: Entry, i: number) => {
    const blocked = why(e);
    return (
      <li key={`${e.memberId}-${e.room.key}-${i}`}>
        <button
          type="button"
          role={menu ? "menuitem" : undefined}
          className={menu ? styles.menuItem : "text-button"}
          aria-disabled={blocked ? true : undefined}
          onClick={() => (blocked ? setSaid(blocked) : choose(e))}
        >
          <i className={styles.dot} style={{ background: memberColor(house, e.memberId) }} aria-hidden="true" />
          <bdi>{label(e)}</bdi>
        </button>
        {blocked ? <span className={styles.why}>{blocked}</span> : null}
      </li>
    );
  };

  const place = menu ? {
    left: Math.max(8, Math.min(menu.x, (typeof window === "undefined" ? 360 : window.innerWidth) - 288)),
    top: Math.max(8, Math.min(menu.y, (typeof window === "undefined" ? 600 : window.innerHeight) - 56 - (menu.entries.length + menu.rooms.length * 3) * 52)),
  } : undefined;

  return (
    <div {...panel} className="split">
      <div
        ref={stage}
        className={`split-stage ${styles.stage}`}
        data-tour="plan"
        data-own-menu
        onContextMenu={(e) => {
          e.preventDefault();
          cancelHold();
          openAt(e.clientX, e.clientY);
        }}
        onPointerDown={(e: ReactPointerEvent) => {
          if (e.pointerType === "mouse" || !e.isPrimary) return;
          cancelHold();
          const { clientX: x, clientY: y, pointerId: id } = e;
          hold.current = { x, y, id, timer: window.setTimeout(() => { hold.current = null; openAt(x, y); }, HOLD_MS) };
        }}
        onPointerMove={(e: ReactPointerEvent) => {
          const h = hold.current;
          if (h && h.id === e.pointerId && Math.hypot(e.clientX - h.x, e.clientY - h.y) > HOLD_SLOP) cancelHold();
        }}
        onPointerUp={cancelHold}
        onPointerCancel={cancelHold}
      >
        <PlanView plan={mine} ghost={ghosts} ghostAbove locale={locale} roomLabel={names.room} />
      </div>

      <div className="split-column">
        {header}
        {controls}
        <section className={styles.panel} aria-labelledby="others-h">
          <h2 id="others-h" className={styles.heading}>{t("build.othersTitle")}</h2>
          <p className={styles.hint}>{t("build.othersHint")}</p>
          <p className={styles.said} role="status">{said}</p>
          {entries.length === 0 ? (
            <p>{t("build.othersNothing")}</p>
          ) : (
            <ul className={styles.list}>{entries.map(item)}</ul>
          )}
        </section>
      </div>

      {menu ? createPortal(
        <div className={styles.menu} data-others-menu role="menu" aria-label={t("build.othersTitle")} style={place}>
          {menu.entries.length === 0 ? (
            <p className={styles.menuEmpty}>{menu.rooms.length === 0 ? t("build.othersMenuNoRoom") : t("build.othersMenuEmpty")}</p>
          ) : (
            <ul className={styles.menuList}>{menu.entries.map(item)}</ul>
          )}
          {menu.rooms.length > 0 ? (
            <ul className={`${styles.menuList} ${styles.menuExtra}`}>
              {menu.rooms.flatMap((key) => [
                onChat ? { id: `chat-${key}`, text: t("build.othersChat", { room: roomName(key) }), run: () => onChat(key) } : null,
                { id: `mem-${key}`, text: t("build.othersMemories", { room: roomName(key) }), run: () => onMemories(key) },
                plan.rooms.some((r) => r.key === key)
                  ? { id: `edit-${key}`, text: t("build.othersEdit", { room: roomName(key) }), run: () => onEdit() }
                  : null,
              ]).filter((x) => x !== null).map((x) => (
                <li key={x.id}>
                  <button type="button" role="menuitem" className={styles.menuItem} onClick={() => { closeMenu(); x.run(); }}>
                    <bdi>{x.text}</bdi>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
