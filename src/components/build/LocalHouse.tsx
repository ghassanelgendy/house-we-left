"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Editor } from "@/components/editor/Editor";
import { HouseScreen } from "@/components/house/HouseScreen";
import type { HouseContext, HouseProblem, HouseTab } from "@/components/house/HouseScreen";
import type { PanelProps } from "@/components/house/names";
import { LanguageSwitch, useT } from "@/components/i18n/LocaleProvider";
import type { Direction, House, Plan } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { MAX_TITLE } from "@/lib/store/localStore";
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

type SaveStatus = "saved" | "saving" | "error";

/**
 * Writes the newest plan a moment after the last change, and at once when the
 * page is hidden or left. The status covers the title as well.
 */
function useAutosave(houseId: string) {
  const [status, setStatus] = useState<SaveStatus>("saved");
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
      await getStore("local").saveVersion(houseId, next, "manual");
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
  }, [houseId]);

  const change = useCallback((next: Plan) => {
    pending.current = next;
    setStatus("saving");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
  }, [flush]);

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

  const isPending = useCallback(() => pending.current !== null, []);
  return { status, setStatus, change, flush, isPending };
}

export interface LocalHouseProps { houseId: string }

/**
 * A house kept in this browser: the shared house screen (Walk, Layers) with
 * an Edit tab, a title edited in place and the autosave status.
 */
export function LocalHouse({ houseId }: LocalHouseProps) {
  const t = useT();
  const router = useRouter();
  const saver = useAutosave(houseId);
  const { status, setStatus, change, flush, isPending } = saver;

  const removeCorrupt = async () => {
    try {
      await getStore("local").deleteHouse(houseId);
    } catch {
      // The list screen offers the same button again if this did not work.
    }
    router.push("/build");
  };

  const renderProblem = (problem: HouseProblem): ReactNode => (
    <div className={styles.plain}>
      <div className={styles.bar}>
        <Link className="text-button" href="/build">{t("build.allHouses")}</Link>
        <LanguageSwitch />
      </div>
      {problem === "missing" ? (
        <>
          <h1 className={styles.heading}>{t("build.notFoundTitle")}</h1>
          <p>{t("build.notFoundBody")}</p>
          <Link className="action" href="/build">{t("build.notFoundLink")}</Link>
        </>
      ) : problem === "corrupt" ? (
        <>
          <h1 className={styles.heading}>{t("build.corruptTitle")}</h1>
          <p>{t("build.corruptBody")}</p>
          <div className={styles.buttons}>
            <button type="button" className="action" onClick={() => void removeCorrupt()}>{t("build.removeIt")}</button>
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
  );

  const note = (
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
  );

  const editTab: HouseTab = {
    id: "edit",
    label: "common.tabEdit",
    render: (ctx) => <EditTab key={ctx.house.id} {...ctx} onChange={change} flush={flush} />,
  };

  return (
    <HouseScreen
      houseId={houseId}
      mode="local"
      back={{ href: "/build", label: t("build.allHouses") }}
      extraTabs={[editTab]}
      // A house with no memories yet is still being drawn, so it opens in the editor.
      initialTab={(house: House) => (house.pins.length === 0 ? "edit" : "walk")}
      renderTitle={(ctx) => (
        <LocalTitle
          key={ctx.house.id}
          house={ctx.house}
          onRenamed={ctx.reload}
          setStatus={(s) => setStatus(s === "saved" && isPending() ? "saving" : s)}
        />
      )}
      note={note}
      renderProblem={renderProblem}
    />
  );
}

/** The house name, as the page's heading, edited in place. */
function LocalTitle({
  house, onRenamed, setStatus,
}: { house: House; onRenamed: () => Promise<void>; setStatus: (s: SaveStatus) => void }) {
  const t = useT();
  const titleId = useId();
  const [title, setTitle] = useState(house.title);
  const [typed, setTyped] = useState(house.title);

  const saveTitle = async () => {
    const next = typed.trim().slice(0, MAX_TITLE).trim();
    if (next === "" || next === title) return setTyped(title);
    setStatus("saving");
    try {
      await getStore("local").renameHouse(house.id, next);
      setTitle(next);
      setTyped(next);
      setStatus("saved");
      void onRenamed();
    } catch {
      setTyped(title);
      setStatus("error");
    }
  };

  return (
    <div>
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
    </div>
  );
}

interface EditTabProps extends HouseContext {
  header: ReactNode;
  panel: PanelProps;
  onChange: (plan: Plan) => void;
  flush: () => Promise<void>;
}

/** The editor as a tab. Leaving it writes what is pending and reads the house again for the other tabs. */
function EditTab({ house, memberId, locale, reload, header, panel, onChange, flush }: EditTabProps) {
  const t = useT();
  // This tab only mounts in the browser, after the house has been read.
  const [hints, setHints] = useState<UnplacedHint[]>(() => readHints(house.id));
  const [plan] = useState<Plan>(() => {
    const version = house.versions.find((v) => v.memberId === memberId) ?? house.versions[0];
    return version?.plan ?? { rooms: [], openings: [] };
  });

  const leave = useRef({ flush, reload });
  useEffect(() => {
    leave.current = { flush, reload };
  });
  useEffect(() => () => {
    const { flush: write, reload: readAgain } = leave.current;
    void write().then(readAgain);
  }, []);

  const edited = useCallback((next: Plan) => {
    forgetHints(house.id);
    onChange(next);
  }, [house.id, onChange]);

  const dismissHints = () => {
    forgetHints(house.id);
    setHints([]);
  };

  return (
    <div {...panel}>
      <Editor plan={plan} onChange={edited} locale={locale}>
        {header}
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
      </Editor>
    </div>
  );
}
