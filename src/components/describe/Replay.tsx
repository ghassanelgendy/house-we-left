"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { isolate } from "@/components/house/names";
import type { PanelProps } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import { placeRooms } from "@/lib/plan/place";
import type { Locale, Relation, RoomGraph } from "@/lib/plan/types";
import styles from "./Replay.module.css";

export interface ReplayProps {
  /** The description as it was spoken, and its English translation. */
  description: { ar: string; en: string };
  /** The saved model output for that description. */
  graph: RoomGraph;
  /** Who described the house, already localised. */
  speaker: string;
  locale: Locale;
  /** Rendered at the top of the reading column (title, tabs). */
  children?: ReactNode;
  panel?: PanelProps;
}

/** Time between one room appearing and the next. */
const STAGGER_MS = 320;
const FADE_MS = 480;
const ARABIC = /[\u0600-\u06ff]/;

function drawnKey(count: number): string {
  if (count === 1) return "describe.drawn1";
  if (count === 2) return "describe.drawn2";
  return count <= 10 ? "describe.drawnFew" : "describe.drawnMany";
}

/**
 * "How this plan started": a description, the recorded model output for it,
 * and a button that runs the real placer on that output in the browser. No
 * model is called and nothing is fetched.
 */
export function Replay({ description, graph, speaker, locale, children, panel }: ReplayProps) {
  const t = useT();
  const placement = useMemo(() => placeRooms(graph), [graph]);
  const keys = useMemo(() => placement.plan.rooms.map((r) => r.key), [placement]);
  /** How many rooms are showing; auto-plays from 0 on mount. */
  const [shown, setShown] = useState<number>(0);
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  }, []);

  useEffect(() => {
    clearTimers();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      timers.current.push(window.setTimeout(() => setShown(keys.length), 0));
    } else {
      keys.forEach((_, i) => {
        timers.current.push(window.setTimeout(() => setShown(i + 1), 80 + i * STAGGER_MS));
      });
    }
    return clearTimers;
  }, [clearTimers, keys]);

  const draw = () => {
    clearTimers();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(keys.length);
      return;
    }
    setShown(0);
    keys.forEach((_, i) => {
      timers.current.push(window.setTimeout(() => setShown(i + 1), 80 + i * STAGGER_MS));
    });
  };

  const nameOf = (id: string) => isolate(graph.rooms.find((r) => r.id === id)?.name ?? id);
  /** "to the left of the hall, through a door" */
  const inWords = (rel: Relation): string => {
    const relation = t(`describe.rel_${rel.direction}`, { room: nameOf(rel.from) });
    return rel.connects === "door" || rel.connects === "open" || rel.connects === "window"
      ? t(`describe.con_${rel.connects}`, { relation })
      : relation;
  };
  const done = shown >= keys.length;

  return (
    <div className="split">
      <div className="split-stage">
        <PlanView
          plan={placement.plan}
          locale={locale}
          roomOpacity={(key) => (keys.indexOf(key) < shown ? 1 : 0)}
          fadeMs={FADE_MS}
        />
      </div>

      <div className="split-column">
        {children}
        <div className={styles.panel} {...panel}>
          {/* The one action comes straight after the sentence that sets it up, so it is on the first screen. */}
          <section className={styles.block}>
            <h2 className={styles.heading}>{t("describe.title")}</h2>
            <p>{t("describe.intro", { name: isolate(speaker) })}</p>
            <p>
              <button type="button" className="action" onClick={draw}>
                {t("describe.again")}
              </button>
            </p>
            <p role="status" className={styles.status}>
              {done ? t(drawnKey(keys.length), { count: keys.length }) : ""}
            </p>
          </section>

          <section className={styles.block}>
            <figure className={styles.words}>
              <figcaption className={styles.label}>{t("describe.original")}</figcaption>
              <blockquote className={styles.original} lang="ar" dir="rtl">{description.ar}</blockquote>
              <p className={styles.label}>{t("describe.translation")}</p>
              <p className={styles.english} lang="en" dir="ltr">{description.en}</p>
            </figure>
            <p>{t("describe.recorded")}</p>
            <p>{t("describe.guess")}</p>
          </section>

          <section className={styles.block}>
              <h2 className={styles.heading}>{t("describe.roomsTitle")}</h2>
              <ul className={styles.rooms}>
                {graph.rooms.map((room) => {
                  const relations = graph.relations.filter((r) => r.to === room.id);
                  return (
                    <li key={room.id} className={styles.roomItem}>
                      <p className={styles.roomName} dir="auto">{room.name}</p>
                      {room.id === graph.entranceRoomId ? <p>{t("describe.entranceRoom")}</p> : null}
                      {relations.map((rel, i) => (
                        <p key={i}>
                          {inWords(rel)}
                          {rel.evidence ? (
                            <span className={styles.evidence} dir="auto">
                              {ARABIC.test(rel.evidence) ? `«${rel.evidence}»` : `“${rel.evidence}”`}
                            </span>
                          ) : null}
                        </p>
                      ))}
                    </li>
                  );
                })}
              </ul>
              {graph.unclear.length > 0 ? (
                <>
                  <h3 className={styles.subheading}>{t("describe.unclearTitle")}</h3>
                  <ul className={styles.unclear}>
                    {graph.unclear.map((line) => (
                      <li key={line} dir="auto">{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
