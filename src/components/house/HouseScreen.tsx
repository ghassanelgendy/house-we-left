"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Tour } from "@/components/tour/Tour";
import type { TourStep } from "@/components/tour/Tour";
import type { KeyboardEvent, ReactNode } from "react";
import { Replay } from "@/components/describe/Replay";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { translate } from "@/lib/i18n";
import { KeepPanel } from "@/components/keep/KeepPanel";
import { ChatHub } from "@/components/build/ChatHub";
import { PlanContextMenu } from "@/components/house/PlanContextMenu";
import { Layers } from "@/components/layers/Layers";
import { Walk } from "@/components/walk/Walk";
import type { House, Locale, Pin, Plan, RoomGraph } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { errorReason } from "@/lib/store/cloudStore";
import { StoreError } from "@/lib/store/types";
import type { HouseStore } from "@/lib/store/types";
import type { Localize, PanelProps } from "./names";
import styles from "./HouseScreen.module.css";
import { homePath, isRtl } from "@/lib/i18n/locales";
import { DEMO_HOUSE_ID, demoHouse } from "@/demo/house";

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
  /**
   * Reads the house again (after a change), without showing the loading
   * state. A failure to reach it keeps the house on screen; a refusal (the
   * visitor was removed, their link switched off) shows why instead.
   */
  reload: () => Promise<void>;
  /** Switches straight to the Walk tab standing in `roomKey`, e.g. to attach a photo or voice note. */
  openRoomInWalk: (roomKey: string) => void;
  /** Switches to another tab of this screen (a tab that is not offered to this visitor is ignored). */
  openTab: (id: string) => void;
}

/** A tab a page adds after the built-in ones, such as "Edit" for a house kept in this browser. */
export interface HouseTab {
  id: string;
  /** Dictionary key of the tab's label. */
  label: string;
  /** The tab's whole view; `header` goes at the top of its reading column, `panel` on its content. */
  render: (ctx: HouseContext & { header: ReactNode; panel: PanelProps }) => ReactNode;
  /** Whether this visitor gets the tab at all; always when omitted. */
  visible?: (ctx: HouseContext) => boolean;
}

/**
 * Why a house cannot be shown. `error`: the store could not be reached (or
 * failed); the others are answers from the store, the last five from the
 * account's API (src/lib/errorCodes.ts).
 */
export type HouseProblem =
  | "missing" | "corrupt" | "error"
  | "signed_out" | "link_revoked" | "link_expired" | "removed" | "forbidden";

/** Problems that a later read will not fix by itself; they replace a house already on screen. */
const FINAL: readonly HouseProblem[] = ["missing", "signed_out", "link_revoked", "link_expired", "removed", "forbidden"];

function readRoomParam(): string | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("room");
  return v && v.length > 0 ? v : null;
}

function writeRoomParam(roomKey: string | null): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (roomKey) url.searchParams.set("room", roomKey);
  else url.searchParams.delete("room");
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(null, "", next);
  }
}

/**
 * Re-reading a house in an account: every 10 s, doubling after each failure, at most every 5 minutes.
 * Often enough that a relative who has just joined, or a new memory, shows up while you watch.
 */
export const POLL_MS = 10_000;
export const POLL_MAX_MS = 5 * 60_000;

/**
 * Numbers reads in the order they start. `accept(n)` is false for an answer
 * older than one already accepted, so a slow, stale read never replaces a
 * newer house on screen.
 */
export function newerOnly() {
  let issued = 0;
  let applied = 0;
  return {
    issue: () => ++issued,
    accept(n: number): boolean {
      if (n < applied) return false;
      applied = n;
      return true;
    },
  };
}

/** The problem a failed read stands for. */
function problemOf(e: unknown): HouseProblem {
  const reason = errorReason(e);
  if (reason === "signed_out" || reason === "link_revoked" || reason === "link_expired" || reason === "removed") return reason;
  if (reason === "forbidden") return "forbidden";
  return e instanceof StoreError && e.code === "invalid" ? "corrupt" : "error";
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
  /** Tabs after Walk and Layers. */
  extraTabs?: HouseTab[];
  /** Saves my version with a room taken from a relative, through the same saver the Edit tab uses. */
  adopt?: (store: HouseStore, houseId: string, plan: Plan) => Promise<void>;
  /** The tab to open first, or a choice made once the house has loaded; Walk when omitted or unknown. */
  initialTab?: string | ((house: House) => string);
  /** The link at the top (or a choice made once the house has loaded); the front page when omitted. */
  back?: { href: string; label: string } | ((ctx: HouseContext) => { href: string; label: string });
  /** Replaces the plain heading once the house has loaded (for a title edited in place). */
  renderTitle?: (ctx: HouseContext) => ReactNode;
  /** Shown under the title; a function gets the house once it has loaded. */
  note?: ReactNode | ((ctx: HouseContext) => ReactNode);
  /** Replaces the whole reading column when the house cannot be shown. */
  renderProblem?: (problem: HouseProblem, retry: () => void) => ReactNode;
  /**
   * Reads the house again every POLL_MS while the page is visible (backing
   * off after failures), so a family's new versions and memories appear.
   */
  poll?: boolean;
  /** While this answers true (unsaved changes in the editor), the poll waits. */
  pollPaused?: () => boolean;
}

/** What each problem says: a heading and a sentence on what to do next. */
const PROBLEM: Record<HouseProblem, { title: string; body: string }> = {
  missing: { title: "common.notFoundTitle", body: "common.notFoundBody" },
  corrupt: { title: "common.errorTitle", body: "common.errorBody" },
  error: { title: "common.errorTitle", body: "common.errorBody" },
  signed_out: { title: "common.signedOutTitle", body: "common.signedOutBody" },
  link_revoked: { title: "common.revokedTitle", body: "common.revokedBody" },
  link_expired: { title: "common.expiredTitle", body: "common.expiredBody" },
  removed: { title: "common.removedTitle", body: "common.removedBody" },
  forbidden: { title: "common.forbiddenTitle", body: "common.forbiddenBody" },
};

const TOUR_SEEN = "hwl.tour.seen";

/** What each tab's tour says; a stop whose part is not on the screen is left out. */
const TOURS: Record<string, TourStep[]> = {
  edit: [
    { target: '[data-tour="plan"]', title: "tour.editPlanTitle", body: "tour.editPlanBody", first: true },
    { target: '[data-tour="add"]', title: "tour.editAddTitle", body: "tour.editAddBody" },
    { target: '[data-tour="room"]', title: "tour.editRoomTitle", body: "tour.editRoomBody" },
    { target: '[data-tour="doors"]', title: "tour.editDoorsTitle", body: "tour.editDoorsBody" },
    { target: '[data-tour="furniture"]', title: "tour.editFurnitureTitle", body: "tour.editFurnitureBody" },
    { target: '[data-tour="memory"]', title: "tour.editMemoryTitle", body: "tour.editMemoryBody", first: true },
    { target: '[data-tour="tabs"]', title: "tour.editTabsTitle", body: "tour.editTabsBody", first: true },
  ],
  walk: [
    { target: '[data-tour="plan"]', title: "tour.walkPlanTitle", body: "tour.walkPlanBody", first: true },
    { target: '[data-tour="tabs"]', title: "tour.walkTabsTitle", body: "tour.walkTabsBody", first: true },
  ],
};
/** The tour that opens by itself on a first visit is short; "How to use" shows every stop. */
const FIRST_TOURS: Record<string, TourStep[]> = Object.fromEntries(
  Object.entries(TOURS).map(([tab, steps]) => [tab, steps.filter((s) => s.first)]),
);

const BUILT_IN = [
  { id: "walk", label: "common.tabWalk" },
  { id: "layers", label: "common.tabLayers" },
  { id: "started", label: "common.tabStarted" },
] as const;

type Load =
  | { status: "loading" }
  | { status: "ready"; house: House; store: HouseStore; memberId: string | null }
  | { status: HouseProblem };

/** The example house ships with the app, so it is there on the first paint; every other house is read first. */
function firstLoad(mode: HouseScreenProps["mode"], houseId: string): Load {
  return mode === "demo" && houseId === DEMO_HOUSE_ID
    ? { status: "ready", house: demoHouse, store: getStore("demo"), memberId: null }
    : { status: "loading" };
}

/**
 * The one screen for a house, whatever keeps it: tabs Walk and Layers, plus
 * "How it started" for the demo, any tabs the page adds, and Keep (print,
 * download, delete) last.
 */
export function HouseScreen({
  houseId, mode, initialTitle, localize, replay, extraTabs, adopt, initialTab, back, renderTitle, note, renderProblem,
  poll = false, pollPaused,
}: HouseScreenProps) {
  const t = useT();
  const { locale } = useLocale();
  const [load, setLoad] = useState<Load>(() => firstLoad(mode, houseId));
  const [attempt, setAttempt] = useState(0);
  /** Null until the house has loaded when the first tab depends on it. */
  const [tab, setTab] = useState<string | null>(typeof initialTab === "function" ? null : initialTab ?? "walk");
  const firstTab = useRef(initialTab);
  const [touring, setTouring] = useState<false | "first" | "all">(false);
  const endTour = useCallback(() => {
    setTouring(false);
    try {
      window.localStorage.setItem(TOUR_SEEN, "1");
    } catch {
      // A browser that keeps nothing simply offers the tour again next time.
    }
  }, []);
  /** The tab buttons are redrawn with each view, so focus is handed back after a switch. */
  const refocus = useRef(false);
  /** When the house was last read, and whether the last re-read failed. */
  const [fresh, setFresh] = useState<"ok" | "failed">("ok");
  /** Read out once, politely, when someone else's memories arrive. */
  const [news, setNews] = useState("");
  /** The house as last shown, to compare a re-read with. */
  const [roomKey, setRoomKey] = useState<string | null>(null);
  /** The room named in the address on arrival; the walk starts again from it once it is known. */
  const [arrival, setArrival] = useState<string | null>(null);
  const handleRoomChange = useCallback((nextKey: string | null) => {
    setRoomKey(nextKey);
    writeRoomParam(nextKey);
  }, []);
  const [shownHouse, setShownHouse] = useState<House | null>(null);
  if (load.status === "ready" && load.house !== shownHouse) {
    if (shownHouse && shownHouse.id === load.house.id) {
      const seen = new Set(shownHouse.pins.map((p) => p.id));
      const arrived = load.house.pins.filter((p) => !seen.has(p.id) && p.memberId !== load.memberId).length;
      const known = new Set(shownHouse.members.map((m) => m.id));
      const joined = load.house.members.filter((m) => !known.has(m.id) && m.id !== load.memberId);
      const parts: string[] = [];
      for (const m of joined.slice(0, 3)) parts.push(translate(locale, "common.joined", { name: m.displayName }));
      if (joined.length > 3) parts.push(translate(locale, "common.joinedMore", { n: joined.length - 3 }));
      if (arrived > 0) parts.push(translate(locale, arrived === 1 ? "common.newMemory" : "common.newMemories", { n: arrived }));
      if (parts.length > 0) setNews(parts.join(" "));
    }
    setShownHouse(load.house);
  }
  // Emptied again after a while, so the same sentence is read out the next time too.
  useEffect(() => {
    if (news === "") return;
    const id = window.setTimeout(() => setNews(""), 12000);
    return () => window.clearTimeout(id);
  }, [news]);

  /** Each read is numbered; a response older than the newest one put on screen is dropped. */
  const [reads] = useState(newerOnly);

  const readOnce = useCallback(async (): Promise<Load> => {
    try {
      const store = getStore(mode);
      const house = await store.getHouse(houseId);
      if (!house) return { status: "missing" };
      const memberId = await store.currentMemberId(houseId);
      return { status: "ready", house, store, memberId };
    } catch (e) {
      return { status: problemOf(e) };
    }
  }, [houseId, mode]);

  /** A numbered read: its answer and its number, to compare with the newest applied. */
  const read = useCallback(async (): Promise<{ n: number; next: Load }> => {
    const n = reads.issue();
    return { n, next: await readOnce() };
  }, [readOnce, reads]);

  useEffect(() => {
    let live = true;
    void read().then(({ n, next }) => {
      // An answer older than one already on screen must not replace it.
      if (!live || !reads.accept(n)) return;
      if (next.status === "ready") {
        const asked = readRoomParam();
        setRoomKey((cur) => cur ?? asked);
        setArrival(asked);
        const pick = firstTab.current;
        if (typeof pick === "function") setTab((was) => was ?? pick(next.house));
      }
      setLoad((cur) => (mode === "demo" && cur.status === "ready" ? cur : next));
    });
    return () => {
      live = false;
    };
  }, [read, attempt, reads, mode]);

  /**
   * Puts a re-read on screen. The house object changes, but every view keeps
   * its own state (tab, room, person, typed text), so nothing jumps. Returns
   * false when the house could not be reached.
   */
  const apply = useCallback(({ n, next }: { n: number; next: Load }): boolean => {
    // An answer that started before one already shown is older news: drop it.
    if (!reads.accept(n)) return true;
    if (next.status === "ready") {
      setLoad(next);
      setFresh("ok");
      return true;
    }
    // A failed re-read keeps the house on screen; a final answer replaces it.
    if ((FINAL as readonly string[]).includes(next.status)) {
      setLoad(next);
      return true;
    }
    setFresh("failed");
    return false;
  }, [reads]);

  const reload = useCallback(async () => {
    apply(await read());
  }, [read, apply]);

  const ready = load.status === "ready";
  const paused = useRef(pollPaused);
  useEffect(() => {
    paused.current = pollPaused;
  });

  /*
   * While the tab is visible: read again every POLL_MS; after a failure wait
   * twice as long each time, up to POLL_MAX_MS. Hidden: nothing, until the
   * tab is shown again. Never while the editor holds unsaved changes.
   */
  useEffect(() => {
    if (!poll || !ready) return;
    let stopped = false;
    let timer: number | null = null;
    let delay = POLL_MS;
    let last = Date.now();
    const wait = (ms: number) => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => void tick(), ms);
    };
    const tick = async () => {
      timer = null;
      if (stopped || document.visibilityState !== "visible") return;
      if (paused.current?.()) return wait(POLL_MS);
      const next = await read();
      if (stopped) return;
      last = Date.now();
      delay = apply(next) ? POLL_MS : Math.min(delay * 2, POLL_MAX_MS);
      wait(delay);
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
        return;
      }
      // Back after a while away: read at once if the next read was already due.
      wait(Math.max(0, last + delay - Date.now()));
    };
    wait(delay);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [poll, ready, read, apply]);

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    document.getElementById(`tab-${tab}`)?.focus();
  }, [tab]);

  const retry = () => {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  const openRoomInWalk = useCallback((nextRoomKey: string) => {
    setRoomKey(nextRoomKey);
    writeRoomParam(nextRoomKey);
    setTab("walk");
  }, []);

  const openTab = useCallback((id: string) => setTab(id), []);

  const ctx: HouseContext | null =
    load.status === "ready"
      ? { house: load.house, store: load.store, locale, memberId: load.memberId, reload, openRoomInWalk, openTab }
      : null;

  const tabs: { id: string; label: string }[] = [
    ...BUILT_IN.filter((item) => item.id !== "started" || replay !== undefined),
    ...(extraTabs ?? []).filter((item) => !item.visible || (ctx !== null && item.visible(ctx)))
      .map(({ id, label }) => ({ id, label })),
    // Print, download and delete: last, for every kind of house.
    { id: "keep", label: "common.tabKeep" },
  ];
  const current = tab !== null && tabs.some((item) => item.id === tab) ? tab : "walk";
  const tourSteps = TOURS[current];

  // A house of one's own opens with the tour once; the example house waits for a tap on "How to use".
  const loaded = load.status === "ready";
  useEffect(() => {
    if (!loaded || mode === "demo" || !tourSteps) return;
    let seen = true;
    try {
      seen = window.localStorage.getItem(TOUR_SEEN) === "1";
    } catch {
      // Without storage the tour could never be remembered, so it is not forced on anyone.
    }
    if (seen) return;
    const timer = window.setTimeout(() => setTouring("first"), 700);
    return () => window.clearTimeout(timer);
  }, [loaded, mode, tourSteps, current]);
  const hasEdit = tabs.some((item) => item.id === "edit");

  const choose = (id: string) => {
    if (id === current) return;
    refocus.current = true;
    // Where the browser can, the two views cross-fade while the plan and the tab bar hold still.
    const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
    if (doc.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      doc.startViewTransition(() => flushSync(() => setTab(id)));
    } else {
      setTab(id);
    }
    // A house in an account may have changed meanwhile; the next view reads it fresh.
    // Not while a save is on its way, nor when leaving the editor: its own
    // unmount writes what is pending and then reads again (flush().then(reload)).
    if (poll && current !== "edit" && !paused.current?.()) void reload();
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = tabs.findIndex((item) => item.id === current);
    const forward = isRtl(locale) ? "ArrowLeft" : "ArrowRight";
    const backKey = isRtl(locale) ? "ArrowRight" : "ArrowLeft";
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
  const problem = load.status !== "ready" && load.status !== "loading" ? PROBLEM[load.status] : null;
  const title =
    load.status === "ready" ? arabicTitle ?? load.house.title
    : problem ? t(mode === "cloud" && load.status === "error" ? "common.offlineTitle" : problem.title)
    : initialTitle ? arabicTitle ?? initialTitle
    : t("common.loading");

  const backTo = typeof back === "function" ? (ctx ? back(ctx) : undefined) : back;
  const header = (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link className="back-chip" href={backTo?.href ?? homePath(locale)}>{backTo?.label ?? t("common.home")}</Link>
        {load.status === "ready" && tourSteps ? (
          <button type="button" className="text-button" onClick={() => setTouring("all")}>{t("tour.open")}</button>
        ) : null}
        <LanguageSwitch />
      </div>
      {(ctx && renderTitle?.(ctx)) ?? (
        <h1 className={problem ? `${styles.title} ${styles.titleProblem}` : styles.title} dir="auto">{title}</h1>
      )}
      {mode === "demo" && load.status !== "missing" && load.status !== "error" ? (
        <p className={styles.note}>{t("common.demoNote")}</p>
      ) : null}
      {note && load.status === "ready" ? <div className={styles.note}>{typeof note === "function" ? (ctx ? note(ctx) : null) : note}</div> : null}
      {poll && load.status === "ready" ? (
        <p className={styles.note}>{t(fresh === "ok" ? "common.updatedNow" : "common.updateFailed")}</p>
      ) : null}
      {poll ? <p className={news ? styles.news : "visually-hidden"} role="status" aria-live="polite">{news}</p> : null}
      {load.status === "ready" ? (
        <div className={styles.tabs} data-tour="tabs" role="tablist" aria-label={t("common.tabsLabel")}>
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
        <ChatHub house={house} store={store} memberId={memberId} locale={locale} />
        <PlanContextMenu
          house={house}
          store={store}
          locale={locale}
          memberId={memberId}
          canEdit={hasEdit}
          onAdopt={!store.readOnly && memberId && house.versions.some((v) => v.memberId === memberId)
            ? async (plan) => { await (adopt ? adopt(store, house.id, plan) : store.saveVersion(house.id, plan, "manual").then(() => undefined)); await reload(); }
            : undefined}
          onOpenMemories={openRoomInWalk}
          onEdit={() => choose("edit")}
        />
        {touring && tourSteps ? <Tour key={current} steps={touring === "first" ? (FIRST_TOURS[current] ?? tourSteps) : tourSteps} onClose={endTour} /> : null}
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
          <Layers
            key={house.id} house={house} locale={locale} localize={localize} panel={panel} memberId={memberId}
            onAdopt={!store.readOnly && memberId && house.versions.some((v) => v.memberId === memberId)
              ? async (plan) => { await (adopt ? adopt(store, house.id, plan) : store.saveVersion(house.id, plan, "manual").then(() => undefined)); await reload(); }
              : undefined}
          >
            {header}
          </Layers>
        ) : current === "started" && replay ? (
          <Replay description={replay.description} graph={replay.graph} speaker={speaker} locale={locale} panel={panel}>
            {header}
          </Replay>
        ) : (
          <Walk
            key={`${house.id} ${arrival ?? ""}`}
            house={house}
            store={store}
            locale={locale}
            localize={localize}
            panel={panel}
            memberId={memberId}
            canDelete={canDelete}
            onChanged={reload}
            initialRoomKey={roomKey}
            onRoomChange={handleRoomChange}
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
        <div className={`split-stage ${styles.emptyStage}`} />
        <div className="split-column">{renderProblem(load.status, retry)}</div>
      </main>
    );
  }

  return (
    <main className="split">
      <div className={problem ? `split-stage ${styles.emptyStage}` : "split-stage"} />
      <div className="split-column">
        {header}
        {load.status === "loading" || !problem ? (
          initialTitle ? <p role="status">{t("common.loading")}</p> : null
        ) : (
          <div className={styles.problem} role="alert">
            <p>{t(mode === "cloud" && load.status === "error" ? "common.offlineBody" : problem.body)}</p>
            <div className={styles.buttons}>
              {load.status === "signed_out" ? (
                <Link className="action" href={`/sign-in?next=${encodeURIComponent(`/h/${houseId}`)}`}>
                  {t("common.signInLink")}
                </Link>
              ) : load.status === "error" || load.status === "corrupt" ? (
                <button type="button" className="action" onClick={retry}>{t("common.retry")}</button>
              ) : null}
              {mode !== "demo" ? (
                <Link className={load.status === "error" || load.status === "signed_out" || load.status === "corrupt" ? "text-button" : "action"} href="/demo">
                  {t("common.demoLink")}
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
