"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Replay } from "@/components/describe/Replay";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { Layers } from "@/components/layers/Layers";
import { Walk } from "@/components/walk/Walk";
import type { House, RoomGraph } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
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

export interface HouseScreenProps {
  houseId: string;
  mode: "demo" | "local" | "cloud";
  /** Shown as the heading until the house has loaded, so the first paint has it. */
  initialTitle?: string;
  /** Arabic title, names and pin text for a house stored in one language. */
  localize?: Localize;
  /** Adds the "How it started" tab. */
  replay?: ReplayData;
}

/** Add a tab here and a case in the render below. */
const TABS = [
  { id: "walk", label: "common.tabWalk" },
  { id: "layers", label: "common.tabLayers" },
  { id: "started", label: "common.tabStarted" },
] as const;
type TabId = (typeof TABS)[number]["id"];

type Load =
  | { status: "loading" }
  | { status: "ready"; house: House; store: HouseStore }
  | { status: "missing" }
  | { status: "error" };

export function HouseScreen({ houseId, mode, initialTitle, localize, replay }: HouseScreenProps) {
  const t = useT();
  const { locale } = useLocale();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<TabId>("walk");
  /** The tab buttons are redrawn with each view, so focus is handed back after a switch. */
  const refocus = useRef(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const store = getStore(mode);
        const house = await store.getHouse(houseId);
        if (live) setLoad(house ? { status: "ready", house, store } : { status: "missing" });
      } catch {
        if (live) setLoad({ status: "error" });
      }
    })();
    return () => {
      live = false;
    };
  }, [houseId, mode, attempt]);

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    document.getElementById(`tab-${tab}`)?.focus();
  }, [tab]);

  const retry = () => {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  const tabs = TABS.filter((item) => item.id !== "started" || replay !== undefined);
  const choose = (id: TabId) => {
    if (id === tab) return;
    refocus.current = true;
    setTab(id);
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = tabs.findIndex((item) => item.id === tab);
    const forward = locale === "ar" ? "ArrowLeft" : "ArrowRight";
    const back = locale === "ar" ? "ArrowRight" : "ArrowLeft";
    const to =
      e.key === forward ? (at + 1) % tabs.length
      : e.key === back ? (at - 1 + tabs.length) % tabs.length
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
    : load.status === "error" ? t("common.errorTitle")
    : initialTitle ? arabicTitle ?? initialTitle
    : t("common.loading");

  const header = (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link className="text-button" href="/">{t("common.home")}</Link>
        <LanguageSwitch />
      </div>
      <h1 className={styles.title} dir="auto">{title}</h1>
      {mode === "demo" && load.status !== "missing" && load.status !== "error" ? (
        <p className={styles.note}>{t("common.demoNote")}</p>
      ) : null}
      {load.status === "ready" ? (
        <div className={styles.tabs} role="tablist" aria-label={t("common.tabsLabel")}>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls="house-panel"
              tabIndex={tab === item.id ? 0 : -1}
              className={tab === item.id ? styles.tabOn : styles.tab}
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

  if (load.status === "ready") {
    const { house, store } = load;
    const panel: PanelProps = { id: "house-panel", role: "tabpanel", "aria-labelledby": `tab-${tab}` };
    const speaker = replay
      ? (locale === "ar" && localize?.memberName?.[replay.speakerId]) ||
        house.members.find((m) => m.id === replay.speakerId)?.displayName ||
        t("walk.unknownMember")
      : "";
    return (
      <main>
        {tab === "layers" ? (
          <Layers key={house.id} house={house} locale={locale} localize={localize} panel={panel}>
            {header}
          </Layers>
        ) : tab === "started" && replay ? (
          <Replay description={replay.description} graph={replay.graph} speaker={speaker} locale={locale} panel={panel}>
            {header}
          </Replay>
        ) : (
          <Walk key={house.id} house={house} store={store} locale={locale} localize={localize} panel={panel}>
            {header}
          </Walk>
        )}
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
            {load.status === "error" ? (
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
