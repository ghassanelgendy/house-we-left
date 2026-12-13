"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocale, useT } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import type { Pin, Plan, Room } from "@/lib/plan/types";
import type { StageData } from "./data";
import styles from "./Stage.module.css";

const subscribeNever = () => () => {};
const EMPTY: Plan = { rooms: [], openings: [] };

/**
 * Scroll states: 0 the plan drawing itself, 1 the plain plan, 2 everyone's
 * versions, 3 the walk. Every block of the page names its state, so a jump
 * (an anchor link, a restored scroll position) lands on the right one.
 */
type State = 0 | 1 | 2 | 3;
const WALK: State = 3;

/**
 * The half of the screen that never moves: Teta Aida's plan, which changes
 * state as the reading column scrolls and answers a tap on any room with what
 * the family remembers there. Without script it shows the plan and the
 * memories of one room.
 */
export function Stage({ data }: { data: StageData }) {
  const t = useT();
  const { locale } = useLocale();
  const [state, setState] = useState<State>(0);
  const [picked, setPicked] = useState(false);
  const [selected, setSelected] = useState(data.firstRoomKey);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  // What a screen reader hears after a tap or "Next": kept in a region that is never hidden.
  const [said, setSaid] = useState("");
  const openedAt = useRef(0);
  // Until the script runs the memories stay readable, to everyone.
  const ready = useSyncExternalStore(subscribeNever, () => true, () => false);

  // The block of the reading column that crosses the reading line sets the state.
  useEffect(() => {
    const blocks = Array.from(document.querySelectorAll<HTMLElement>("[data-stage-state]"));
    if (blocks.length === 0 || typeof IntersectionObserver === "undefined") return;
    const wide = window.matchMedia("(min-width: 800px)");
    let observer: IntersectionObserver | null = null;
    const watch = () => {
      observer?.disconnect();
      // Beside the stage the line is the middle of the screen; under it, the middle of what is left.
      const line = wide.matches ? 50 : 78;
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target as HTMLElement;
            for (const b of blocks) b.toggleAttribute("data-active", b === el);
            setState(Number(el.dataset.stageState) as State);
            setPicked(false);
            setOpen(false);
          }
        },
        { rootMargin: `-${line}% 0px -${100 - line}% 0px` },
      );
      for (const b of blocks) observer.observe(b);
    };
    watch();
    wide.addEventListener("change", watch);
    return () => {
      wide.removeEventListener("change", watch);
      observer?.disconnect();
    };
  }, []);

  // An opened memory folds away again as soon as the visitor goes back to reading.
  useEffect(() => {
    if (!open) return;
    openedAt.current = window.scrollY;
    const onScroll = () => {
      if (Math.abs(window.scrollY - openedAt.current) > 48) setOpen(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open]);

  const kind = useCallback(
    (k: string) => t(k === "photo" ? "landing.kindPhoto" : k === "voice" ? "landing.kindVoice" : "landing.kindText"),
    [t],
  );
  const announce = useCallback(
    (key: string, i: number) => {
      const r = data.rooms[key];
      if (!r) return;
      const m = r.memories[i];
      setSaid(m ? `${r.name}. ${m.author}, ${kind(m.kind)}: ${m.text}` : `${r.name}. ${t("landing.memoryNone")}`);
    },
    [data.rooms, kind, t],
  );

  const tap = useCallback(
    (key: string) => {
      setSelected(key);
      setIndex(0);
      setPicked(true);
      announce(key, 0);
    },
    [announce],
  );

  const walking = state === WALK || picked;
  const room = data.rooms[selected];
  const memories = room?.memories ?? [];
  const current = memories.length ? index % memories.length : 0;
  const roomLabel = useCallback((r: Room) => data.rooms[r.key]?.name ?? r.name, [data.rooms]);
  const pinColor = useCallback((p: Pin) => data.pinColors[p.id] ?? "", [data.pinColors]);

  return (
    <aside
      className={styles.stage}
      aria-label={t("landing.stageLabel")}
      data-state={state}
      data-walk={walking ? "on" : "off"}
      data-open={open ? "" : undefined}
    >
      {/* Botanical fern silhouettes along blueprint corners */}
      <svg className={`${styles.fern} ${styles.fernTL}`} data-parallax-fern="tl" viewBox="0 0 160 160" fill="none" aria-hidden="true">
        <path d="M0 0 C25 32, 42 58, 72 86" stroke="#4F6B5B" strokeWidth="1.5" />
        <path d="M18 16 C32 10, 44 12, 52 22 C40 24, 28 24, 18 16 Z" fill="#4F6B5B" />
        <path d="M32 34 C48 24, 62 28, 70 38 C56 42, 44 40, 32 34 Z" fill="#4F6B5B" />
        <path d="M48 54 C66 44, 80 48, 88 58 C72 62, 58 60, 48 54 Z" fill="#4F6B5B" />
        <path d="M14 28 C10 44, 14 58, 24 68 C26 54, 24 40, 14 28 Z" fill="#4F6B5B" />
        <path d="M32 48 C28 64, 34 78, 44 86 C46 72, 42 58, 32 48 Z" fill="#4F6B5B" />
      </svg>
      <svg className={`${styles.fern} ${styles.fernBR}`} data-parallax-fern="br" viewBox="0 0 160 160" fill="none" aria-hidden="true">
        <path d="M0 0 C25 32, 42 58, 72 86" stroke="#4F6B5B" strokeWidth="1.5" />
        <path d="M18 16 C32 10, 44 12, 52 22 C40 24, 28 24, 18 16 Z" fill="#4F6B5B" />
        <path d="M32 34 C48 24, 62 28, 70 38 C56 42, 44 40, 32 34 Z" fill="#4F6B5B" />
        <path d="M48 54 C66 44, 80 48, 88 58 C72 62, 58 60, 48 54 Z" fill="#4F6B5B" />
        <path d="M14 28 C10 44, 14 58, 24 68 C26 54, 24 40, 14 28 Z" fill="#4F6B5B" />
      </svg>
      <div className={styles.motes} aria-hidden="true">
        <span className={`dust-mote ${styles.mote1}`} />
        <span className={`dust-mote ${styles.mote2}`} />
        <span className={`dust-mote ${styles.mote3}`} />
        <span className={`dust-mote ${styles.mote4}`} />
      </div>

      <div className={styles.inner} data-ui>
        <div className={styles.stageHeader} aria-hidden="true">
          <span className={styles.stagePill}>
            <span className={styles.stagePillDot} />
            {locale === "ar" ? "مخطط تفاعلي · اضغط على أي غرفة" : "LIVE BLUEPRINT · TAP ANY ROOM"}
          </span>
          <span className={styles.stageScale}>
            {locale === "ar" ? "مقياس الذاكرة" : "GRID · MEMORY SCALE"}
          </span>
        </div>
        <div className={styles.planBox}>
          <div className={`${styles.layer} ${styles.base}`}>
            <PlanView
              plan={data.plan}
              pins={data.pins}
              ghost={[data.frame]}
              selectedKey={walking ? selected : null}
              marker={walking && room ? room.centre : null}
              onRoomTap={tap}
              roomLabel={roomLabel}
              pinColor={pinColor}
              locale={locale}
            />
          </div>
          <div className={`${styles.layer} ${styles.versions}`} aria-hidden={state !== 2}>
            <PlanView plan={EMPTY} ghost={[...data.versions, data.frame]} locale={locale} />
          </div>
        </div>

        <div className={styles.dock}>
          <div className={`${styles.pane} ${styles.hint}`} aria-hidden={walking || state === 2}>
            <p className={styles.paneTitle}>{t("landing.stageHintTitle")}</p>
            <p className={styles.paneText}>{t("landing.stageHint")}</p>
          </div>

          <div className={`${styles.pane} ${styles.legend}`} aria-hidden={walking || state !== 2}>
            <p className={styles.paneTitle}>{t("landing.stageLayersTitle")}</p>
            <p className={styles.paneText}>{t("landing.stageLayers")}</p>
            <ul className={styles.people}>
              {data.legend.map((p) => (
                <li key={p.name}>
                  <i style={{ background: p.color }} />
                  {p.name}
                </li>
              ))}
            </ul>
          </div>

          <p className="visually-hidden" aria-live="polite">
            {said}
          </p>

          <div className={`${styles.pane} ${styles.memory}`} aria-hidden={ready && !walking}>
            <div className={styles.memoryHead}>
              <p className={styles.paneTitle}>
                {room?.name}
                {memories.length > 1 ? (
                  <span className={styles.count}>
                    {t("landing.memoryCount", { n: current + 1, total: memories.length })}
                  </span>
                ) : null}
              </p>
              <span className={styles.controls}>
                {memories.length > 1 ? (
                  <button
                    type="button"
                    className={styles.control}
                    aria-label={t("landing.memoryNextAria")}
                    onClick={() => {
                      const next = (current + 1) % memories.length;
                      setIndex(next);
                      announce(selected, next);
                    }}
                  >
                    {t("landing.memoryNext")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`${styles.control} ${styles.more}`}
                  aria-expanded={open}
                  onClick={() => setOpen(!open)}
                >
                  {t(open ? "landing.memoryLess" : "landing.memoryMore")}
                </button>
              </span>
            </div>
            {memories.length === 0 ? <p className={styles.paneText}>{t("landing.memoryNone")}</p> : null}
            <ul className={styles.memories} key={selected}>
              {memories.map((m, i) => (
                <li key={m.id} className={styles.item} data-current={i === current ? "" : undefined}>
                  {m.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a small local SVG drawing
                    <img
                      className={styles.photo}
                      src={m.photo}
                      alt={t("landing.photoAlt", { name: m.author })}
                      width={120}
                      height={90}
                      loading="lazy"
                    />
                  ) : null}
                  <div>
                    <p className={styles.byline}>
                      <i style={{ background: m.color }} />
                      {m.author} · {kind(m.kind)}
                    </p>
                    <p className={styles.caption} lang={data.textLang} dir={data.textLang === "ar" ? "rtl" : "ltr"}>
                      {m.text}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </aside>
  );
}
