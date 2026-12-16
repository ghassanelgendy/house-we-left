"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

export interface CanvasView { k: number; x: number; y: number }

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 8;
const HOME: CanvasView = { k: 1, x: 0, y: 0 };

function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Zoom and pan for a canvas, as a transform on one inner element:
 * the mouse wheel zooms at the pointer; holding Space (or the middle button)
 * and dragging moves around; two fingers pinch and pan; the buttons zoom
 * about the middle. Pure view state: the plan itself is never touched.
 *
 * `onGestureStart` is called when a two-finger gesture begins, so the owner
 * can drop a one-finger drag that was already under way.
 */
export function useCanvasView(onGestureStart: () => void) {
  const viewport = useRef<HTMLDivElement>(null);
  const [view, setViewState] = useState<CanvasView>(HOME);
  const current = useRef(view);
  useLayoutEffect(() => {
    current.current = view;
  });
  const [grab, setGrab] = useState<"idle" | "ready" | "moving">("idle");
  const hovering = useRef(false);
  const space = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | { kind: "pan"; id: number; sx: number; sy: number; ox: number; oy: number }
    | { kind: "pinch"; dist: number; cx: number; cy: number }
    | null
  >(null);
  const startedGesture = useRef(onGestureStart);
  useLayoutEffect(() => {
    startedGesture.current = onGestureStart;
  });

  /** Keeps some of the plan in view however far it is pushed. */
  const clamp = useCallback((v: CanvasView): CanvasView => {
    const el = viewport.current;
    const w = el?.clientWidth ?? 0;
    const h = el?.clientHeight ?? 0;
    const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k));
    return {
      k,
      x: Math.min(w * 0.8, Math.max(-k * w * 0.8, v.x)),
      y: Math.min(h * 0.8, Math.max(-k * h * 0.8, v.y)),
    };
  }, []);
  const setView = useCallback((v: CanvasView) => setViewState(clamp(v)), [clamp]);

  /** Zoom by `factor`, keeping the point (cx, cy) of the viewport where it is. */
  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    const v = current.current;
    const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * factor));
    const f = k / v.k;
    setView({ k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f });
  }, [setView]);

  const zoomBy = useCallback((factor: number) => {
    const el = viewport.current;
    zoomAt(factor, (el?.clientWidth ?? 0) / 2, (el?.clientHeight ?? 0) / 2);
  }, [zoomAt]);
  const reset = useCallback(() => setViewState(HOME), []);

  // The wheel must be able to stop the page from scrolling, which a React handler cannot.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const wheelLike = e.ctrlKey || e.deltaMode !== 0 || (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 40);
      if (wheelLike) {
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        zoomAt(Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
      } else {
        // A trackpad's two-finger slide moves around.
        const v = current.current;
        setView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, setView]);

  // Space turns the pointer into a hand while it is over the canvas.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typingIn(e.target) || !hovering.current) return;
      e.preventDefault();
      if (!space.current) {
        space.current = true;
        setGrab((g) => (g === "idle" ? "ready" : g));
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      space.current = false;
      setGrab((g) => (g === "ready" ? "idle" : g));
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  /** A one-finger drag already begun must not go on while two fingers are down. */
  const releaseCaptures = (id: number, from: EventTarget | null) => {
    const root = viewport.current;
    for (let n = from instanceof Element ? from : null; n && n !== root; n = n.parentElement) {
      try {
        if (n.hasPointerCapture(id)) n.releasePointerCapture(id);
      } catch {
        // A pointer that is gone has nothing to release.
      }
    }
  };

  const beginPinch = () => {
    const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
    gesture.current = { kind: "pinch", dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    startedGesture.current();
  };

  const bind = {
    onPointerEnter: () => {
      hovering.current = true;
    },
    onPointerLeave: () => {
      hovering.current = false;
    },
    onPointerDownCapture: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "touch") {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 2) {
          for (const id of pointers.current.keys()) if (id !== e.pointerId) releaseCaptures(id, e.target);
          e.stopPropagation();
          beginPinch();
        } else if (pointers.current.size > 2) {
          e.stopPropagation();
        }
        return;
      }
      if (space.current || e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        gesture.current = { kind: "pan", id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: current.current.x, oy: current.current.y };
        setGrab("moving");
      }
    },
    onPointerMoveCapture: (e: ReactPointerEvent<HTMLDivElement>) => {
      const g = gesture.current;
      if (e.pointerType === "touch" && pointers.current.has(e.pointerId)) {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (g?.kind === "pan" && g.id === e.pointerId) {
        e.stopPropagation();
        setView({ ...current.current, x: g.ox + e.clientX - g.sx, y: g.oy + e.clientY - g.sy });
      } else if (g?.kind === "pinch" && pointers.current.size >= 2) {
        e.stopPropagation();
        const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
        const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        const r = viewport.current?.getBoundingClientRect();
        const v = current.current;
        const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * (dist / g.dist)));
        const f = k / v.k;
        // Zoom about the fingers' midpoint, and follow the midpoint as it moves.
        const px = g.cx - (r?.left ?? 0);
        const py = g.cy - (r?.top ?? 0);
        setView({ k, x: px - (px - v.x) * f + (cx - g.cx), y: py - (py - v.y) * f + (cy - g.cy) });
        gesture.current = { kind: "pinch", dist, cx, cy };
      }
    },
    onPointerUpCapture: (e: ReactPointerEvent<HTMLDivElement>) => end(e),
    onPointerCancelCapture: (e: ReactPointerEvent<HTMLDivElement>) => end(e),
  };

  function end(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    const wasPinch = g?.kind === "pinch" && pointers.current.has(e.pointerId);
    pointers.current.delete(e.pointerId);
    if (g?.kind === "pan" && g.id === e.pointerId) {
      gesture.current = null;
      setGrab(space.current ? "ready" : "idle");
      e.stopPropagation();
    } else if (g?.kind === "pinch") {
      // The fingers that made the pinch are not a tap on a room.
      if (wasPinch) e.stopPropagation();
      if (pointers.current.size < 2) gesture.current = null;
    }
  }

  return { viewport, view, grab, bind, zoomBy, reset, busy: () => gesture.current !== null };
}
