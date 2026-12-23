"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import styles from "./Tour.module.css";

/** One stop: a part of the screen, found by CSS selector, and what to say about it. */
export interface TourStep {
  target: string;
  /** Dictionary keys, so the words follow the reader's language. */
  title: string;
  body: string;
  /** Part of the short tour that opens by itself. */
  first?: boolean;
}

const GAP = 12;
const PAD = 6;

interface Box { top: number; left: number; width: number; height: number }

function visibleBox(selector: string): Box | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
}

/**
 * A short guided tour: dims the page, lights up one part at a time and
 * explains it in a card. A stop whose part is not on the screen is skipped.
 * Escape, "Skip" and the last button all end it with `onClose`.
 */
export function Tour({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) {
  const t = useT();
  const titleId = useId();
  const card = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  /** The stops that can be shown right now, found once when the tour opens. */
  const [stops, setStops] = useState<TourStep[] | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    // Known only in the browser, after the page is on the screen.
    // The screen may need a room chosen before it can show the parts the tour talks about; it hears this and does it.
    window.dispatchEvent(new Event("hwl:tour-start"));
    const timer = window.setTimeout(() => {
      const found = steps.filter((s) => visibleBox(s.target));
      if (found.length === 0) onClose();
      else setStops(found);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [steps, onClose]);

  const stop = stops?.[at] ?? null;

  const measure = useCallback(() => {
    if (!stop) return;
    setBox(visibleBox(stop.target));
  }, [stop]);

  // Bring the part into view, then follow it while the page moves or the window changes.
  useLayoutEffect(() => {
    if (!stop) return;
    const el = document.querySelector(stop.target);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    let frame = requestAnimationFrame(measure);
    const again = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    // Smooth scrolling and a resizing stage settle over a moment; follow them.
    const settle = window.setInterval(measure, 120);
    const stopSettling = window.setTimeout(() => window.clearInterval(settle), 900);
    window.addEventListener("scroll", again, true);
    window.addEventListener("resize", again);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(settle);
      window.clearTimeout(stopSettling);
      window.removeEventListener("scroll", again, true);
      window.removeEventListener("resize", again);
    };
  }, [stop, measure]);

  // The card sits below the lit part, or above it, or over its lower edge when the part fills the screen.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el || !box) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
    const floor = vh - nav - 8;
    let top = box.top + box.height + PAD + GAP;
    if (top + h > floor) top = box.top - PAD - GAP - h;
    if (top < 8) top = Math.max(8, floor - h - GAP);
    const left = Math.min(Math.max(8, box.left + box.width / 2 - w / 2), vw - w - 8);
    setPlace({ top, left });
  }, [box, at]);

  // Each stop is announced: the card takes focus.
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
  }, [at, stops]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!stops || !stop) return null;
  const last = at === stops.length - 1;

  return (
    <div className={styles.root}>
      {box ? (
        <div
          className={styles.light}
          aria-hidden="true"
          style={{ top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 }}
        />
      ) : null}
      <div
        ref={card}
        className={styles.card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-label={t("tour.label")}
        tabIndex={-1}
        style={place ? { top: place.top, left: place.left } : { visibility: "hidden" }}
      >
        <p className={styles.count}>{t("tour.stepOf", { n: at + 1, total: stops.length })}</p>
        <h2 id={titleId} className={styles.title}>{t(stop.title)}</h2>
        <p className={styles.body}>{t(stop.body)}</p>
        <div className={styles.buttons}>
          {last ? null : <button type="button" className="text-button" onClick={onClose}>{t("tour.skip")}</button>}
          {at > 0 ? <button type="button" className="text-button" onClick={() => setAt(at - 1)}>{t("tour.back")}</button> : null}
          <button type="button" className="action" onClick={() => (last ? onClose() : setAt(at + 1))}>
            {t(last ? "tour.done" : "tour.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
