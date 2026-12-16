"use client";

import { useEffect, useState } from "react";
import type { RefObject } from "react";

export interface RoomMenu { x: number; y: number; roomKey: string | null }

const HOLD_MS = 500;
const SLOP = 10;

/**
 * A menu for the room under the pointer: a right-click on a computer, a press
 * and hold on a phone. `roomAt` turns a screen position into a room key (or
 * null on bare canvas). `onOpen` runs first, so the caller can drop a drag
 * that the same press had begun.
 */
export function useRoomMenu(
  target: RefObject<HTMLElement | null>,
  roomAt: (clientX: number, clientY: number) => string | null,
  onOpen: (roomKey: string | null) => void,
  options: {
    /** Leave presses inside this selector to someone else's own menu. */
    ignore?: string;
    /** Open only over a room; over bare ground the browser's own menu stays. */
    needRoom?: boolean;
  } = {},
) {
  const { ignore, needRoom = false } = options;
  const [menu, setMenu] = useState<RoomMenu | null>(null);

  useEffect(() => {
    const el = target.current;
    if (!el) return;
    let hold: { timer: number; x: number; y: number; id: number } | null = null;
    const skipped = (t: EventTarget | null) => !!ignore && t instanceof Element && t.closest(ignore) !== null;
    const open = (x: number, y: number): boolean => {
      const roomKey = roomAt(x, y);
      if (needRoom && roomKey === null) return false;
      onOpen(roomKey);
      setMenu({ x, y, roomKey });
      return true;
    };
    const stop = () => {
      if (hold) window.clearTimeout(hold.timer);
      hold = null;
    };
    const context = (e: MouseEvent) => {
      if (e.defaultPrevented || skipped(e.target)) return;
      stop();
      if (open(e.clientX, e.clientY)) e.preventDefault();
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || !e.isPrimary || skipped(e.target)) return;
      stop();
      const { clientX: x, clientY: y, pointerId: id } = e;
      hold = { x, y, id, timer: window.setTimeout(() => { hold = null; open(x, y); }, HOLD_MS) };
    };
    const move = (e: PointerEvent) => {
      if (hold && hold.id === e.pointerId && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > SLOP) stop();
    };
    el.addEventListener("contextmenu", context);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
    return () => {
      stop();
      el.removeEventListener("contextmenu", context);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", stop);
      el.removeEventListener("pointercancel", stop);
    };
  }, [target, roomAt, onOpen, ignore, needRoom]);

  // Escape, a press elsewhere, a scroll or a resize puts the menu away.
  useEffect(() => {
    if (!menu) return;
    const away = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && away();
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-room-menu]")) away();
    };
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

  return { menu, close: () => setMenu(null) };
}
