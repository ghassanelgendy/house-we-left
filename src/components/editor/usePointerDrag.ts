import { useCallback, useLayoutEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

/** A pointer position in CSS pixels of the viewport. */
export interface ClientPoint { x: number; y: number }

export interface PointerDragHandlers<T> {
  /** The pointer went down and came up without moving past the threshold. */
  onTap?: (target: T, at: ClientPoint) => void;
  /** The pointer moved past the threshold: a drag begins at `from`. */
  onStart?: (target: T, from: ClientPoint) => void;
  /** Called for the move that starts the drag and for every move after it. */
  onMove?: (target: T, from: ClientPoint, to: ClientPoint) => void;
  /** The pointer was lifted after a drag. */
  onEnd?: (target: T) => void;
  /** The browser took the pointer away mid-drag: whatever the drag did must be undone. */
  onCancel?: (target: T) => void;
}

export interface PointerDragProps {
  onPointerDown: (e: ReactPointerEvent<Element>) => void;
  onPointerMove: (e: ReactPointerEvent<Element>) => void;
  onPointerUp: (e: ReactPointerEvent<Element>) => void;
  onPointerCancel: (e: ReactPointerEvent<Element>) => void;
  /** Losing the capture without a lift (the element was moved or the browser took it) is a cancel. */
  onLostPointerCapture: (e: ReactPointerEvent<Element>) => void;
}

/** Movement in CSS pixels below which a press is a tap, not a drag. */
export const DRAG_THRESHOLD = 7;

interface Active<T> {
  pointerId: number;
  /** The element that was pressed and holds the pointer. */
  el: Element;
  target: T;
  from: ClientPoint;
  dragging: boolean;
}

/**
 * Tap or drag with Pointer Events only. Spread `bind(target)` on each element
 * that can be pressed; the element captures the pointer, so moves keep
 * arriving when the finger leaves it. One pointer at a time: a second finger
 * is ignored until the first is lifted.
 */
export function usePointerDrag<T>(
  handlers: PointerDragHandlers<T>,
  threshold: number = DRAG_THRESHOLD,
): (target: T) => PointerDragProps {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const active = useRef<Active<T> | null>(null);

  return useCallback(
    (target: T): PointerDragProps => ({
      onPointerDown(e) {
        // The innermost pressed element wins; its parents see the same event and leave it.
        // A press whose element has left the page can never end; it must not block the next one.
        if (active.current !== null && !active.current.el.isConnected) active.current = null;
        if (active.current !== null || !e.isPrimary || e.button !== 0) return;
        active.current = { pointerId: e.pointerId, el: e.currentTarget, target, from: { x: e.clientX, y: e.clientY }, dragging: false };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // A pointer that is already gone cannot be captured; the press still counts as a tap.
        }
      },
      onPointerMove(e) {
        const a = active.current;
        if (!a || a.pointerId !== e.pointerId || a.el !== e.currentTarget) return;
        const to = { x: e.clientX, y: e.clientY };
        if (!a.dragging) {
          if (Math.hypot(to.x - a.from.x, to.y - a.from.y) < threshold) return;
          a.dragging = true;
          latest.current.onStart?.(a.target, a.from);
        }
        latest.current.onMove?.(a.target, a.from, to);
      },
      onPointerUp(e) {
        const a = active.current;
        if (!a || a.pointerId !== e.pointerId || a.el !== e.currentTarget) return;
        active.current = null;
        if (a.dragging) latest.current.onEnd?.(a.target);
        else latest.current.onTap?.(a.target, { x: e.clientX, y: e.clientY });
      },
      onPointerCancel(e) {
        const a = active.current;
        if (!a || a.pointerId !== e.pointerId || a.el !== e.currentTarget) return;
        active.current = null;
        if (a.dragging) latest.current.onCancel?.(a.target);
      },
      onLostPointerCapture(e) {
        // After a normal lift, onPointerUp has already cleared the press, so this does nothing.
        const a = active.current;
        if (!a || a.pointerId !== e.pointerId || a.el !== e.currentTarget) return;
        active.current = null;
        if (a.dragging) latest.current.onCancel?.(a.target);
      },
    }),
    [threshold],
  );
}
