"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Editor } from "@/components/editor/Editor";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import type { Direction, House, Plan } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { MAX_TITLE } from "@/lib/store/localStore";
import { StoreError } from "@/lib/store/types";
import type { HouseStore } from "@/lib/store/types";
import styles from "./LocalHouse.module.css";

/** A wizard answer the placer could not honour, kept by name for the hint list. */
export interface UnplacedHint { room: string; from: string; direction: Direction }

/** Where the build screen leaves the hints for a new house until the editor has shown them. */
export function unplacedKey(houseId: string): string {
  return `hwl.unplaced.${houseId}`;
}

const DIRECTIONS: readonly Direction[] = ["left", "right", "ahead", "behind", "unknown"];
const SAVE_DELAY_MS = 600;

function readHints(houseId: string): UnplacedHint[] {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(unplacedKey(houseId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (h): h is UnplacedHint =>
        typeof h === "object" && h !== null
        && typeof (h as UnplacedHint).room === "string"
        && typeof (h as UnplacedHint).from === "string"
        && DIRECTIONS.includes((h as UnplacedHint).direction),
    );
  } catch {
    return [];
  }
}

function forgetHints(houseId: string): void {
  try {
    window.sessionStorage.removeItem(unplacedKey(houseId));
  } catch {
    // Nothing to forget when the browser keeps no session data.
  }
}

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "corrupt" }
  | { status: "unavailable" }
  | { status: "ready"; house: House; plan: Plan; store: HouseStore };

export interface LocalHouseProps { houseId: string }

/** A house kept in this browser, opened for editing. */
export function LocalHouse({ houseId }: LocalHouseProps) {
  const t = useT();
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const store = getStore("local");
        const house = await store.getHouse(houseId);
        if (!live) return;
        if (!house) return setLoad({ status: "missing" });
        const memberId = await store.currentMemberId(houseId);
        if (!live) return;
        const version = house.versions.find((v) => v.memberId === memberId) ?? house.versions[0];
        setLoad({ status: "ready", house, store, plan: version?.plan ?? { rooms: [], openings: [] } });
      } catch (e) {
        if (!live) return;
        setLoad({ status: e instanceof StoreError && e.code === "invalid" ? "corrupt" : "unavailable" });
      }
    })();
    return () => {
      live = false;
    };
  }, [houseId]);

  if (load.status === "ready") {
    return <ReadyHouse key={load.house.id} house={load.house} plan={load.plan} store={load.store} />;
  }

  const removeCorrupt = async () => {
    try {
      await getStore("local").deleteHouse(houseId);
    } catch {
      // The list screen offers the same button again if this did not work.
    }
    router.push("/build");
  };

  return (
    <main className="split">
      <div className="split-stage" />
      <div className={`split-column ${styles.plain}`}>
        <div className={styles.bar}>
          <Link className="text-button" href="/build">{t("build.allHouses")}</Link>
          <LanguageSwitch />
        </div>
        {load.status === "loading" ? (
          <h1 className={styles.heading} role="status">{t("build.loading")}</h1>
        ) : load.status === "missing" ? (
          <>
            <h1 className={styles.heading}>{t("build.notFoundTitle")}</h1>
            <p>{t("build.notFoundBody")}</p>
            <Link className="action" href="/build">{t("build.notFoundLink")}</Link>
          </>
        ) : load.status === "corrupt" ? (
          <>
            <h1 className={styles.heading}>{t("build.corruptTitle")}</h1>
            <p>{t("build.corruptBody")}</p>
            <div className={styles.buttons}>
              <button type="button" className="action" onClick={removeCorrupt}>{t("build.removeIt")}</button>
              <Link className="text-button" href="/build">{t("build.backToList")}</Link>
            </div>
          </>
        ) : (
          <>
            <h1 className={styles.heading}>{t("build.errorTitle")}</h1>
            <p>{t("build.storageOff")}</p>
            <Link className="action" href="/build">{t("build.backToList")}</Link>
          </>
        )}
      </div>
    </main>
  );
}

type SaveStatus = "saved" | "saving" | "error";

function ReadyHouse({ house, plan, store }: { house: House; plan: Plan; store: HouseStore }) {
  const t = useT();
  const { locale } = useLocale();
  const titleId = useId();
  const [title, setTitle] = useState(house.title);
  const [typed, setTyped] = useState(house.title);
  const [status, setStatus] = useState<SaveStatus>("saved");
  // This component only ever mounts in the browser, after the house has been read.
  const [hints, setHints] = useState<UnplacedHint[]>(() => readHints(house.id));

  /** The newest plan not yet written; null when everything is saved. */
  const pending = useRef<Plan | null>(null);
  const timer = useRef<number | null>(null);
  const askedToPersist = useRef(false);

  const flush = useCallback(async () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    try {
      await store.saveVersion(house.id, next, "manual");
      if (pending.current === null) setStatus("saved");
      if (!askedToPersist.current) {
        askedToPersist.current = true;
        // Asks the browser not to clear this site's data when it runs short of space.
        void navigator.storage?.persist?.().catch(() => false);
      }
    } catch {
      // Kept for the next try, unless a newer plan has arrived meanwhile.
      pending.current ??= next;
      setStatus("error");
    }
  }, [store, house.id]);

  const onChange = useCallback((next: Plan) => {
    pending.current = next;
    setStatus("saving");
    forgetHints(house.id);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
  }, [flush, house.id]);

  /* Nothing waits for the timer when the page is being put away or left. */
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onLeave = () => void flush();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onLeave);
      void flush();
    };
  }, [flush]);

  const saveTitle = async () => {
    const next = typed.trim().slice(0, MAX_TITLE).trim();
    if (next === "" || next === title) return setTyped(title);
    setStatus("saving");
    try {
      await store.renameHouse(house.id, next);
      setTitle(next);
      setTyped(next);
      setStatus(pending.current === null ? "saved" : "saving");
    } catch {
      setTyped(title);
      setStatus("error");
    }
  };

  const dismissHints = () => {
    forgetHints(house.id);
    setHints([]);
  };

  return (
    <main>
      {/*
        INTEGRATION POINT. Walk, Layers and pins for a house kept in this browser
        come from HouseScreen (src/components/house/HouseScreen.tsx) with
        mode="local". When that is wired in, this Editor becomes its "Edit" tab:
        keep everything in this component and render it as that tab's content.
      */}
      <Editor plan={plan} onChange={onChange} locale={locale}>
        <header className={styles.header}>
          <div className={styles.bar}>
            <Link className="text-button" href="/build">{t("build.allHouses")}</Link>
            <LanguageSwitch />
          </div>
          <h1 className="visually-hidden" dir="auto">{title}</h1>
          <label className="visually-hidden" htmlFor={titleId}>{t("build.titleLabel")}</label>
          <input
            id={titleId}
            className={styles.title}
            type="text"
            dir="auto"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={MAX_TITLE}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={() => void saveTitle()}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setTyped(title);
            }}
          />
          <p className={styles.note}>
            {t("build.deviceOnly")}{" "}
            <span role="status" className={styles.saveState} data-save={status}>
              {status === "error" ? (
                <button type="button" className={`text-button ${styles.retry}`} onClick={() => void flush()}>
                  {t("build.saveError")}
                </button>
              ) : t(status === "saving" ? "build.saving" : "build.saved")}
            </span>
          </p>
          {hints.length > 0 ? (
            <section className={styles.hints} aria-label={t("build.hintsTitle")}>
              <h2 className={styles.hintsTitle}>{t("build.hintsTitle")}</h2>
              <ul className={styles.hintList}>
                {hints.map((h, i) => (
                  <li key={i}>{t(`build.unplaced_${h.direction}`, { room: h.room, from: h.from })}</li>
                ))}
              </ul>
              <button type="button" className="text-button" onClick={dismissHints}>{t("build.dismiss")}</button>
            </section>
          ) : null}
        </header>
      </Editor>
    </main>
  );
}
