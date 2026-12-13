"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { DescribeForm } from "@/components/describe/DescribeForm";
import { Editor } from "@/components/editor/Editor";
import type { HouseContext } from "@/components/house/HouseScreen";
import { useNames } from "@/components/house/names";
import type { PanelProps } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import { Wizard } from "@/components/wizard/Wizard";
import type { ErrorCode } from "@/lib/errorCodes";
import { errorText } from "@/lib/i18n";
import { rectsOverlap } from "@/lib/geometry/rect";
import { memberColor } from "@/lib/plan/colors";
import { alignedVersions } from "@/lib/plan/diff";
import { planFromGraph, takenKeys } from "@/lib/plan/fromGraph";
import type { UnplacedHint } from "@/lib/plan/fromGraph";
import type { Direction, Plan, PlanVersion, Rect, RoomGraph } from "@/lib/plan/types";
import { errorReason } from "@/lib/store/cloudStore";
import type { Autosave } from "./useAutosave";
import styles from "./LocalHouse.module.css";

export type { UnplacedHint };

/** Where the build screen leaves the hints for a new plan until the editor has shown them. */
export function unplacedKey(houseId: string): string {
  return `hwl.unplaced.${houseId}`;
}

/** Reasons after which this visitor can no longer change the house at all. */
export const REFUSED: readonly ErrorCode[] = ["signed_out", "removed", "link_revoked", "link_expired", "not_found"];

const DIRECTIONS: readonly Direction[] = ["left", "right", "ahead", "behind", "unknown"];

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

/** Keeps the hints for the editor; a nicety, so a browser that keeps no session data just skips them. */
export function keepHints(houseId: string, hints: UnplacedHint[]): void {
  if (hints.length === 0) return;
  try {
    window.sessionStorage.setItem(unplacedKey(houseId), JSON.stringify(hints));
  } catch {
    // The plan itself is saved; only the hints are lost.
  }
}

function forgetHints(houseId: string): void {
  try {
    window.sessionStorage.removeItem(unplacedKey(houseId));
  } catch {
    // Nothing to forget when the browser keeps no session data.
  }
}

export interface EditTabProps extends HouseContext {
  header: ReactNode;
  panel: PanelProps;
  saver: Autosave;
  /** The server's DESCRIBE_ENABLED switch: adds "Describe it in your own words" to "Start my version". */
  describeEnabled?: boolean;
}

/**
 * The Edit tab for any store that can be changed: the visitor's own version
 * of the plan, saved through `store.saveVersion` for the member they act as
 * (the owner in this browser; the owner or a relative in an account). A
 * relative with no version yet first chooses how to start one.
 */
export function EditTab(props: EditTabProps) {
  const { house, memberId, store, saver } = props;
  const [plan, setPlan] = useState<Plan | null>(() => {
    // The plan last handed to the saver wins: the house on screen may be a read
    // from before that change was written (switching tabs away and back quickly).
    const handed = saver.lastPlan(house.id);
    if (handed) return handed;
    const mine = house.versions.find((v) => v.memberId === memberId);
    if (mine) return mine.plan;
    // A house in this browser always has its one person's version; the first is the fallback.
    return store.mode === "local" ? house.versions[0]?.plan ?? { rooms: [], openings: [] } : null;
  });
  if (!plan) return <StartVersion {...props} onStarted={setPlan} />;
  return <EditPlan {...props} plan={plan} />;
}

/** The editor itself. Leaving it writes what is pending and reads the house again for the other tabs. */
function EditPlan({ house, store, locale, memberId, reload, openRoomInWalk, header, panel, saver, plan }: EditTabProps & { plan: Plan }) {
  const t = useT();
  const names = useNames(house, locale);
  // This tab only mounts in the browser, after the house has been read.
  const [hints, setHints] = useState<UnplacedHint[]>(() => readHints(house.id));
  /** A plan drawn from a description stays marked as a first guess until the person changes it. */
  const mine = house.versions.find((v) => v.memberId === memberId) ?? (store.mode === "local" ? house.versions[0] : undefined);
  const [changed, setChanged] = useState(false);
  const [latestPlan, setLatestPlan] = useState<Plan>(plan);
  const [editorRev, setEditorRev] = useState(0);
  const [showOthersShaded, setShowOthersShaded] = useState(false);
  const [freeShape, setFreeShape] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(() => plan.rooms[0]?.key ?? null);
  const guess = mine?.source === "ai" && !changed;
  const { change, flush, status, reason } = saver;
  const hasOthers = house.versions.length > 1;
  const otherGhosts = useMemo(() => {
    if (!hasOthers) return [];
    const activeId = mine?.memberId ?? memberId;
    return alignedVersions(house)
      .filter((v) => v.memberId !== activeId)
      .map((v) => ({
        plan: v.plan,
        color: memberColor(house, v.memberId),
        label: names.member(v.memberId),
        visibility: "ghost" as const,
      }));
  }, [hasOthers, house, memberId, mine?.memberId, names]);

  const leave = useRef({ flush, reload });
  useEffect(() => {
    leave.current = { flush, reload };
  });
  useEffect(() => () => {
    const { flush: write, reload: readAgain } = leave.current;
    void write().then(readAgain);
  }, []);

  // A save refused because this visitor is no longer in the house: read it again, so the screen says why.
  useEffect(() => {
    if (status === "error" && reason && REFUSED.includes(reason)) void reload();
  }, [status, reason, reload]);

  const edited = useCallback((next: Plan) => {
    setChanged(true);
    setLatestPlan(next);
    forgetHints(house.id);
    change(store, house.id, next);
  }, [house.id, change, store]);

  const handleRoomResize = useCallback((key: string, nextRect: Rect) => {
    setLatestPlan((cur) => {
      const target = cur.rooms.find((r) => r.key === key);
      if (!target) return cur;
      if (cur.rooms.some((r) => r.key !== key && rectsOverlap(nextRect, r))) return cur;
      const nextPlan: Plan = {
        ...cur,
        rooms: cur.rooms.map((r) => (r.key === key ? { ...r, ...nextRect } : r)),
      };
      setChanged(true);
      forgetHints(house.id);
      change(store, house.id, nextPlan);
      return nextPlan;
    });
  }, [house.id, change, store]);

  const dismissHints = () => {
    forgetHints(house.id);
    setHints([]);
  };

  const modeControls = (
    <div className={styles.buttons}>
      {hasOthers ? (
        <button
          type="button"
          className="text-button"
          aria-pressed={showOthersShaded}
          onClick={() => {
            setShowOthersShaded((v) => {
              const next = !v;
              if (!next && !freeShape) setEditorRev((n) => n + 1);
              return next;
            });
          }}
        >
          {t("build.showOthersShaded")}
        </button>
      ) : null}
      <button
        type="button"
        className="text-button"
        aria-pressed={freeShape}
        onClick={() => {
          setFreeShape((v) => {
            const next = !v;
            if (!next && !showOthersShaded) setEditorRev((n) => n + 1);
            return next;
          });
        }}
      >
        {t(freeShape || showOthersShaded ? "build.backToEditor" : "build.freeShapeResize")}
      </button>
    </div>
  );

  if (showOthersShaded || freeShape) {
    const activeRoom = latestPlan.rooms.find((r) => r.key === selectedKey) ?? null;
    return (
      <div {...panel} className="split">
        <div className="split-stage">
          <PlanView
            plan={latestPlan}
            ghost={showOthersShaded ? otherGhosts : undefined}
            ghostAbove
            selectedKey={selectedKey}
            onRoomTap={setSelectedKey}
            onRoomResize={handleRoomResize}
            locale={locale}
            roomLabel={names.room}
          />
        </div>
        <div className="split-column">
          {header}
          {modeControls}
          <p className={styles.note}>{t("build.freeShapeHint")}</p>
          {activeRoom ? (
            <p className={styles.saveState}>
              {t("build.roomDimensions", { name: names.room(activeRoom), w: activeRoom.w, h: activeRoom.h })}
            </p>
          ) : (
            <p className={styles.note}>{t("build.pickRoomToResize")}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div {...panel}>
      <Editor key={editorRev} plan={latestPlan} onChange={edited} locale={locale} onOpenRoomMemories={openRoomInWalk}>
        {header}
        {modeControls}
        {guess ? <p className={styles.guess}>{t("build.guessNote")}</p> : null}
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

type Start =
  | { phase: "choose" }
  | { phase: "wizard" }
  | { phase: "describe" }
  | { phase: "saving"; plan: Plan; source: PlanVersion["source"] }
  | { phase: "failed"; plan: Plan; source: PlanVersion["source"]; reason: ErrorCode | null };

/**
 * "Start my version": a copy of the owner's plan (same room keys, so the
 * family's memories stay in their rooms), an empty start through the
 * wizard, or (when switched on) a description in the person's own words.
 * The first version is saved at once, so it shows as a layer.
 */
function StartVersion({
  house, store, locale, reload, header, panel, onStarted, describeEnabled = false,
}: EditTabProps & { onStarted: (plan: Plan) => void }) {
  const t = useT();
  const names = useNames(house, locale);
  const [state, setState] = useState<Start>({ phase: "choose" });
  const owner = house.members.find((m) => m.role === "owner");
  const from = house.versions.find((v) => v.memberId === owner?.id) ?? house.versions[0];
  const fromName = from ? names.member(from.memberId) : "";

  const begin = async (plan: Plan, source: PlanVersion["source"]) => {
    setState({ phase: "saving", plan, source });
    try {
      await store.saveVersion(house.id, plan, source);
      onStarted(plan);
      void reload();
    } catch (e) {
      const reason = errorReason(e);
      setState({ phase: "failed", plan, source, reason });
      if (reason && REFUSED.includes(reason)) void reload();
    }
  };

  /** A graph from the wizard or the model: new rooms never take a key another version has used. */
  const fromGraph = (graph: RoomGraph, source: PlanVersion["source"]) => {
    const { plan, hints } = planFromGraph(graph, takenKeys(house));
    keepHints(house.id, hints);
    void begin(plan, source);
  };

  if (state.phase === "wizard") {
    return (
      <div {...panel}>
        <Wizard onDone={(graph) => fromGraph(graph, "wizard")} locale={locale}>
          <div className={styles.wizardHead}>
            {header}
            <button type="button" className="text-button" onClick={() => setState({ phase: "choose" })}>
              {t("build.startBack")}
            </button>
          </div>
        </Wizard>
      </div>
    );
  }

  const back = (
    <button type="button" className="text-button" onClick={() => setState({ phase: "choose" })}>
      {t("build.startBack")}
    </button>
  );

  if (state.phase === "describe") {
    return (
      <div className="split">
        <div className="split-stage">
          {from ? <PlanView plan={from.plan} locale={locale} roomLabel={names.room} /> : null}
        </div>
        <div className="split-column">
          {header}
          <div {...panel} className={styles.start}>
            {back}
            <DescribeForm locale={locale} enabled onGraph={(graph) => fromGraph(graph, "ai")} />
          </div>
        </div>
      </div>
    );
  }

  const busy = state.phase === "saving";
  return (
    <div className="split">
      <div className="split-stage">
        {from ? <PlanView plan={from.plan} locale={locale} roomLabel={names.room} /> : null}
      </div>
      <div className="split-column">
        {header}
        <div {...panel}>
        <section className={styles.start} aria-labelledby="start-version">
          <h2 id="start-version" className={styles.hintsTitle}>{t("build.startTitle")}</h2>
          <p>{t("build.startIntro")}</p>
          {from ? (
            <div className={styles.choice}>
              <button
                type="button" className="action" disabled={busy}
                onClick={() => void begin(structuredClone(from.plan), "manual")}
              >
                <bdi>{t("build.startCopy", { name: fromName })}</bdi>
              </button>
              <p className={styles.note}>{t("build.startCopyNote")}</p>
            </div>
          ) : null}
          <div className={styles.choice}>
            <button type="button" className="text-button" disabled={busy} onClick={() => setState({ phase: "wizard" })}>
              {t("build.startEmpty")}
            </button>
            <p className={styles.note}>{t("build.startEmptyNote")}</p>
          </div>
          {describeEnabled ? (
            <div className={styles.choice}>
              <button type="button" className="text-button" disabled={busy} onClick={() => setState({ phase: "describe" })}>
                {t("build.startDescribe")}
              </button>
              <p className={styles.note}>{t("build.startDescribeNote")}</p>
            </div>
          ) : null}
          <p role="status">{busy ? t("build.startSaving") : ""}</p>
          {state.phase === "failed" ? (
            <div role="alert" className={styles.choice}>
              <p>{errorText(locale, state.reason)}</p>
              <button type="button" className="text-button" onClick={() => void begin(state.plan, state.source)}>
                {t("build.tryAgain")}
              </button>
            </div>
          ) : null}
        </section>
        </div>
      </div>
    </div>
  );
}
