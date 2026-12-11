"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { Walk } from "@/components/walk/Walk";
import type { Localize } from "@/components/walk/Walk";
import type { House } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import type { HouseStore } from "@/lib/store/types";
import styles from "./HouseScreen.module.css";

export interface HouseScreenProps {
  houseId: string;
  mode: "demo" | "local" | "cloud";
  /** Shown as the heading until the house has loaded, so the first paint has it. */
  initialTitle?: string;
  /** Arabic room names and pin text for a house stored in one language. */
  localize?: Localize;
}

/** Add a tab here and a case in the render below. */
const TABS = [{ id: "walk", label: "common.tabWalk" }] as const;
type TabId = (typeof TABS)[number]["id"];

type Load =
  | { status: "loading" }
  | { status: "ready"; house: House; store: HouseStore }
  | { status: "missing" }
  | { status: "error" };

export function HouseScreen({ houseId, mode, initialTitle, localize }: HouseScreenProps) {
  const t = useT();
  const { locale } = useLocale();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<TabId>("walk");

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

  const retry = () => {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  const title =
    load.status === "ready" ? load.house.title
    : load.status === "missing" ? t("common.notFoundTitle")
    : load.status === "error" ? t("common.errorTitle")
    : initialTitle ?? t("common.loading");

  const header = (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link className="text-button" href="/">{t("common.home")}</Link>
        <LanguageSwitch />
      </div>
      <h1 className={styles.title} dir="auto">{title}</h1>
      {mode === "demo" && load.status !== "missing" && load.status !== "error" ? (
        <p>{t("common.demoNote")}</p>
      ) : null}
      {load.status === "ready" ? (
        <div className={styles.tabs} role="tablist" aria-label={t("common.tabsLabel")}>
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={tab === item.id}
              className={tab === item.id ? styles.tabOn : styles.tab}
              onClick={() => setTab(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      ) : null}
    </header>
  );

  if (load.status === "ready") {
    return (
      <main>
        <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "walk" ? (
            <Walk key={load.house.id} house={load.house} store={load.store} locale={locale} localize={localize}>
              {header}
            </Walk>
          ) : null}
        </div>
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
