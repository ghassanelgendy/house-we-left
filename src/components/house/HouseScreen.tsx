"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Replay } from "@/components/describe/Replay";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { KeepPanel } from "@/components/keep/KeepPanel";
import { Layers } from "@/components/layers/Layers";
import { Walk } from "@/components/walk/Walk";
import type { House, Locale, Pin, RoomGraph } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { StoreError } from "@/lib/store/types";
import type { HouseStore } from "@/lib/store/types";
import type { Localize, PanelProps } from "./names";
import styles from "./HouseScreen.module.css";

/** A description and the saved model output for it, shown as "How it started". */
export interface ReplayData {
  description: { ar: string; en: string };
  graph: RoomGraph;
  /** The member who gave the description. */
  speakerId: string;
}

/** What a view gets from the screen. */
export interface HouseContext {
  house: House;
  store: HouseStore;
  locale: Locale;
  /** The member this visitor acts as, or null. */
  memberId: string | null;
  /** Reads the house again (after a change), without showing the loading state. */
  reload: () => Promise<void>;
}

/** A tab a page adds after the built-in ones, such as "Edit" for a house kept in this browser. */
export interface HouseTab {
  id: string;
  /** Dictionary key of the tab's label. */
  label: string;
  /** The tab's whole view; `header` goes at the top of its reading column, `panel` on its content. */
  render: (ctx: HouseContext & { header: ReactNode; panel: PanelProps }) => ReactNode;
}

export type HouseProblem = "missing" | "corrupt" | "error";

export interface HouseScreenProps {
  houseId: string;
  mode: "demo" | "local" | "cloud";
  /** Shown as the heading until the house has loaded, so the first paint has it. */
  initialTitle?: string;
  /** Arabic title, names and pin text for a house stored in one language. */
  localize?: Localize;
  /** Adds the "How it started" tab. */
  replay?: ReplayData;
  /** Tabs after Walk and Layers. */
  extraTabs?: HouseTab[];
  /** The tab to open first, or a choice made once the house has loaded; Walk when omitted or unknown. */
  initialTab?: string | ((house: House) => string);
  /** The link at the top; the front page when omitted. */
  back?: { href: string; label: string };
  /** Replaces the plain heading once the house has loaded (for a title edited in place). */
  renderTitle?: (ctx: HouseContext) => ReactNode;
  /** Shown under the title. */
  note?: ReactNode;
  /** Replaces the whole reading column when the house cannot be shown. */
  renderProblem?: (problem: HouseProblem, retry: () => void) => ReactNode;
}

const BUILT_IN = [
  { id: "walk", label: "common.tabWalk" },
  { id: "layers", label: "common.tabLayers" },
  { id: "started", label: "common.tabStarted" },
] as const;

type Load =
  | { status: "loading" }
  | { status: "ready"; house: House; store: HouseStore; memberId: string | null }
  | { status: HouseProblem };

/**
 * The one screen for a house, whatever keeps it: tabs Walk and Layers, plus
 * "How it started" for the demo, any tabs the page adds, and Keep (print,
 * download, delete) last.
 */
export function HouseScreen({
  houseId, mode, initialTitle, localize, replay, extraTabs, initialTab, back, renderTitle, note, renderProblem,
}: HouseScreenProps) {
  const t = useT();
  const { locale } = useLocale();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  /** Null until the house has loaded when the first tab depends on it. */
  const [tab, setTab] = useState<string | null>(typeof initialTab === "function" ? null : initialTab ?? "walk");
  const firstTab = useRef(initialTab);
  /** The tab buttons are redrawn with each view, so focus is handed back after a switch. */
  const refocus = useRef(false);

  const read = useCallback(async (): Promise<Load> => {
    try {
      const store = getStore(mode);
      const house = await store.getHouse(houseId);
      if (!house) return { status: "missing" };
      const memberId = await store.currentMemberId(houseId).catch(() => null);
      return { status: "ready", house, store, memberId };
    } catch (e) {
      return { status: e instanceof StoreError && e.code === "invalid" ? "corrupt" : "error" };
    }
  }, [houseId, mode]);

  useEffect(() => {
    let live = true;
    void read().then((next) => {
      if (!live) return;
      setLoad(next);
      const pick = firstTab.current;
      if (next.status === "ready" && typeof pick === "function") setTab((was) => was ?? pick(next.house));
    });
    return () => {
      live = false;
    };
  }, [read, attempt]);

  const reload = useCallback(async () => {
    const next = await read();
    // A failed re-read keeps the house on screen; the next change reads again.
    if (next.status === "ready") setLoad(next);
  }, [read]);

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    document.getElementById(`tab-${tab}`)?.focus();
  }, [tab]);

  const retry = () => {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  const tabs: { id: string; label: string }[] = [
    ...BUILT_IN.filter((item) => item.id !== "started" || replay !== undefined),
    ...(extraTabs ?? []).map(({ id, label }) => ({ id, label })),
    // Print, download and delete: last, for every kind of house.
    { id: "keep", label: "common.tabKeep" },
  ];
  const current = tab !== null && tabs.some((item) => item.id === tab) ? tab : "walk";
  const choose = (id: string) => {
    if (id === current) return;
    refocus.current = true;
    setTab(id);
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = tabs.findIndex((item) => item.id === current);
    const forward = locale === "ar" ? "ArrowLeft" : "ArrowRight";
    const backKey = locale === "ar" ? "ArrowRight" : "ArrowLeft";
    const to =
      e.key === forward ? (at + 1) % tabs.length
      : e.key === backKey ? (at - 1 + tabs.length) % tabs.length
      : e.key === "Home" ? 0
      : e.key === "End" ? tabs.length - 1
      : -1;
    if (to < 0) return;
    e.preventDefault();
    choose((tabs[to] as (typeof tabs)[number]).id);
  };

  const arabicTitle = locale === "ar" ? localize?.title : undefined;
  const title =
    load.status === "ready" ? arabicTitle ?? load.house.title
    : load.status === "missing" ? t("common.notFoundTitle")
    : load.status === "corrupt" || load.status === "error" ? t("common.errorTitle")
    : initialTitle ? arabicTitle ?? initialTitle
    : t("common.loading");

  const ctx: HouseContext | null =
    load.status === "ready"
      ? { house: load.house, store: load.store, locale, memberId: load.memberId, reload }
      : null;

  const header = (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link className="text-button" href={back?.href ?? "/"}>{back?.label ?? t("common.home")}</Link>
        <LanguageSwitch />
      </div>
      {ctx && renderTitle ? renderTitle(ctx) : <h1 className={styles.title} dir="auto">{title}</h1>}
      {mode === "demo" && load.status !== "missing" && load.status !== "error" ? (
        <p className={styles.note}>{t("common.demoNote")}</p>
      ) : null}
      {note && load.status === "ready" ? <div className={styles.note}>{note}</div> : null}
      {load.status === "ready" ? (
        <div className={styles.tabs} role="tablist" aria-label={t("common.tabsLabel")}>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={current === item.id}
              aria-controls="house-panel"
              tabIndex={current === item.id ? 0 : -1}
              className={current === item.id ? styles.tabOn : styles.tab}
              onClick={() => choose(item.id)}
              onKeyDown={onTabKey}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      ) : null}
    </header>
  );

  if (load.status === "ready" && ctx) {
    const { house, store, memberId } = load;
    const panel: PanelProps = { id: "house-panel", role: "tabpanel", "aria-labelledby": `tab-${current}` };
    const extra = extraTabs?.find((item) => item.id === current);
    const me = memberId ? house.members.find((m) => m.id === memberId) : undefined;
    /** The owner may delete any memory; everyone else only their own. */
    const canDelete = (pin: Pin) => !store.readOnly && !!me && (me.role === "owner" || pin.memberId === me.id);
    const speaker = replay
      ? (locale === "ar" && localize?.memberName?.[replay.speakerId]) ||
        house.members.find((m) => m.id === replay.speakerId)?.displayName ||
        t("walk.unknownMember")
      : "";
    return (
      <main>
        {extra ? (
          extra.render({ ...ctx, header, panel })
        ) : current === "keep" ? (
          <KeepPanel
            house={house}
            store={store}
            locale={locale}
            memberId={memberId}
            localize={localize}
            header={header}
            panel={panel}
          />
        ) : current === "layers" ? (
          <Layers key={house.id} house={house} locale={locale} localize={localize} panel={panel} memberId={memberId}>
            {header}
          </Layers>
        ) : current === "started" && replay ? (
          <Replay description={replay.description} graph={replay.graph} speaker={speaker} locale={locale} panel={panel}>
            {header}
          </Replay>
        ) : (
          <Walk
            key={house.id}
            house={house}
            store={store}
            locale={locale}
            localize={localize}
            panel={panel}
            memberId={memberId}
            canDelete={canDelete}
            onChanged={reload}
          >
            {header}
          </Walk>
        )}
      </main>
    );
  }

  if (load.status !== "loading" && load.status !== "ready" && renderProblem) {
    return (
      <main className="split">
        <div className="split-stage" />
        <div className="split-column">{renderProblem(load.status, retry)}</div>
      </main>
    );
  }

  return (
    <main className="split">
      <div className="split-stage" />
      <div className="split-column">
        {header}
        {load.status === "loading" ? (
          initialTitle ? <p role="status">{t("common.loading")}</p> : null
        ) : (
          <div className={styles.problem} role="alert">
            <p>{t(load.status === "missing" ? "common.notFoundBody" : "common.errorBody")}</p>
            {load.status !== "missing" ? (
              <button type="button" className="action" onClick={retry}>{t("common.retry")}</button>
            ) : mode !== "demo" ? (
              <Link className="action" href="/demo">{t("common.demoLink")}</Link>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}
