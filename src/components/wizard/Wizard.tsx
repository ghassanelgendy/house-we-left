"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { StageEmpty } from "@/components/build/StageEmpty";
import { useT } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import { placeRooms } from "@/lib/plan/place";
import { MAX_QUICK_ROOMS, ROOM_KINDS } from "@/lib/plan/types";
import type { Direction, Locale, RoomGraph, RoomKind, SizeClass } from "@/lib/plan/types";
import { answerId, graphFromAnswers, guessKind } from "@/lib/plan/wizard";
import type { WizardAnswer } from "@/lib/plan/wizard";
import styles from "./Wizard.module.css";

export interface WizardProps {
  onDone: (graph: RoomGraph) => void;
  locale: Locale;
  /** Shown at the top of the paper column, above the question. */
  children?: ReactNode;
}

/** One question is on screen at a time; "more" is the pause between two rooms. */
type Step = "name" | "nextTo" | "direction" | "size" | "more";

interface Draft extends WizardAnswer {
  /** The visitor picked the kind by hand, so the name no longer changes it. */
  kindByHand: boolean;
}

interface State { answers: WizardAnswer[]; draft: Draft; step: Step }

const BLANK: Draft = { name: "", kind: "other", size: "medium", nextTo: null, direction: "unknown", kindByHand: false };
const MAX_NAME = 60;
const SIZES: readonly { size: SizeClass; label: string }[] = [
  { size: "small", label: "wizard.sizeSmall" },
  { size: "medium", label: "wizard.sizeMedium" },
  { size: "large", label: "wizard.sizeLarge" },
];

function countKey(count: number): string {
  if (count === 1) return "wizard.count1";
  if (count === 2) return "wizard.count2";
  return count <= 10 ? "wizard.countFew" : "wizard.countMany";
}

/**
 * Builds a house from a few plain questions, one room at a time. The plan so
 * far is drawn on the stage after every answer.
 */
export function Wizard({ onDone, locale, children }: WizardProps) {
  const t = useT();
  const [{ answers, draft, step }, setState] = useState<State>({ answers: [], draft: BLANK, step: "name" });
  const [missing, setMissing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const qId = useId();
  const nameId = useId();
  const kindId = useId();
  const hintId = useId();
  const errorId = useId();

  const first = answers.length === 0;
  const full = answers.length >= MAX_QUICK_ROOMS;
  /** The room being asked about joins the drawing as soon as it has a name. */
  const drawn = useMemo(
    () => (step === "name" || step === "more" ? answers : [...answers, draft]),
    [answers, draft, step],
  );
  const plan = useMemo(() => placeRooms(graphFromAnswers(drawn)).plan, [drawn]);
  const newest = plan.rooms[drawn.length - 1]?.key ?? null;

  /* Each new question takes the focus, so Enter and the keyboard carry on from it. */
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("[data-first]")?.focus();
  }, [step, answers.length]);

  const go = (next: Partial<State>) => {
    setMissing(false);
    setState((s) => ({ ...s, ...next }));
  };

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    if (draft.name.trim() === "") {
      setMissing(true);
      panel.current?.querySelector<HTMLElement>("[data-first]")?.focus();
      return;
    }
    const previous = answerId(answers.length - 1);
    if (first) go({ step: "size" });
    // With one room so far there is nothing to choose between.
    else if (answers.length === 1) go({ draft: { ...draft, nextTo: previous }, step: "direction" });
    else go({ draft: { ...draft, nextTo: draft.nextTo ?? previous }, step: "nextTo" });
  };

  const finishRoom = (size: SizeClass) => {
    const { name, kind, nextTo, direction } = draft;
    go({ answers: [...answers, { name, kind, size, nextTo, direction }], draft: BLANK, step: "more" });
  };

  const back = () => {
    if (step === "more") {
      // Takes the last room off the plan and reopens its last question.
      const last = answers[answers.length - 1];
      if (!last) return;
      go({ answers: answers.slice(0, -1), draft: { ...last, kindByHand: true }, step: "size" });
    } else if (step === "size") go({ step: first ? "name" : "direction" });
    else if (step === "direction") go({ step: answers.length > 1 ? "nextTo" : "name" });
    else if (step === "nextTo") go({ step: "name" });
    else if (!first) go({ draft: BLANK, step: "more" });
  };

  const draftName = draft.name.trim();
  const nextToName = answers[Number((draft.nextTo ?? "r1").slice(1)) - 1]?.name ?? "";
  const lastName = answers[answers.length - 1]?.name ?? "";
  const canGoBack = !(step === "name" && first);

  return (
    <div className="split">
      <div className="split-stage">
        {plan.rooms.length > 0 ? (
          <PlanView plan={plan} selectedKey={step === "name" ? null : newest} locale={locale} />
        ) : (
          <StageEmpty text={t("wizard.stageEmpty")} locale={locale} />
        )}
      </div>

      <div className={`split-column ${styles.column}`}>
        {children}
        <div className={styles.panel} ref={panel}>
          {step === "name" ? (
            <form className={styles.block} onSubmit={submitName} noValidate>
              <h2 className={styles.q}>
                <label htmlFor={nameId}>{t(first ? "wizard.firstQ" : "wizard.nextQ")}</label>
              </h2>
              <div className={styles.row}>
                <input
                  id={nameId}
                  data-first
                  className="field"
                  type="text"
                  dir="auto"
                  autoComplete="off"
                  enterKeyHint="next"
                  maxLength={MAX_NAME}
                  value={draft.name}
                  aria-invalid={missing ? true : undefined}
                  aria-describedby={missing ? `${errorId} ${hintId}` : hintId}
                  onChange={(e) => {
                    const name = e.target.value;
                    setMissing(false);
                    setState((s) => ({
                      ...s,
                      draft: { ...s.draft, name, kind: s.draft.kindByHand ? s.draft.kind : guessKind(name) },
                    }));
                  }}
                />
                {missing ? <p id={errorId} className={styles.error} role="alert">{t("wizard.nameMissing")}</p> : null}
                <p id={hintId} className={styles.hint}>{t("wizard.nameHint")}</p>
              </div>
              <div className={styles.row}>
                <label htmlFor={kindId}>{t("wizard.kindLabel")}</label>
                <select
                  id={kindId}
                  className={`field ${styles.select}`}
                  value={draft.kind}
                  onChange={(e) => {
                    const kind = e.target.value as RoomKind;
                    setState((s) => ({ ...s, draft: { ...s.draft, kind, kindByHand: true } }));
                  }}
                >
                  {ROOM_KINDS.map((k) => <option key={k} value={k}>{t(`editor.kind_${k}`)}</option>)}
                </select>
                <p className={styles.hint}>{t("wizard.kindHint")}</p>
              </div>
              <div className={styles.buttons}>
                <button type="submit" className="action">{t("wizard.continue")}</button>
                {canGoBack ? <button type="button" className="text-button" onClick={back}>{t("wizard.back")}</button> : null}
              </div>
            </form>
          ) : null}

          {step === "nextTo" ? (
            <div className={styles.block} role="group" aria-labelledby={qId}>
              <h2 id={qId} className={styles.q}>{t("wizard.nextToQ", { name: draftName })}</h2>
              <div className={styles.choices}>
                {answers.map((a, i) => {
                  const id = answerId(i);
                  const on = id === draft.nextTo;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={on ? styles.choiceOn : styles.choice}
                      data-first={on ? true : undefined}
                      onClick={() => go({ draft: { ...draft, nextTo: id }, step: "direction" })}
                    >
                      <span dir="auto">{a.name}</span>
                    </button>
                  );
                })}
              </div>
              <button type="button" className="text-button" onClick={back}>{t("wizard.back")}</button>
            </div>
          ) : null}

          {step === "direction" ? (
            <div className={styles.block} role="group" aria-labelledby={qId}>
              <h2 id={qId} className={styles.q}>
                {t("wizard.directionQ", { name: draftName, other: nextToName })}
              </h2>
              {/* Laid out as on the plan: left stays on the left in Arabic too. */}
              <div className={styles.compass} dir="ltr">
                {([
                  ["ahead", "wizard.dirAhead", styles.wide],
                  ["left", "wizard.dirLeft", ""],
                  ["right", "wizard.dirRight", ""],
                  ["behind", "wizard.dirBehind", styles.wide],
                ] as const).map(([direction, label, extra], i) => (
                  <button
                    key={direction}
                    type="button"
                    className={[draft.direction === direction ? styles.choiceOn : styles.choice, styles.centre, extra].filter(Boolean).join(" ")}
                    data-first={i === 0 ? true : undefined}
                    onClick={() => go({ draft: { ...draft, direction: direction as Direction }, step: "size" })}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              <div className={styles.buttons}>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => go({ draft: { ...draft, direction: "unknown" }, step: "size" })}
                >
                  {t("wizard.dirUnknown")}
                </button>
                <button type="button" className="text-button" onClick={back}>{t("wizard.back")}</button>
              </div>
            </div>
          ) : null}

          {step === "size" ? (
            <div className={styles.block} role="group" aria-labelledby={qId}>
              <h2 id={qId} className={styles.q}>{t("wizard.sizeQ", { name: draftName })}</h2>
              <div className={styles.sizes}>
                {SIZES.map(({ size, label }) => (
                  <button
                    key={size}
                    type="button"
                    className={[draft.size === size ? styles.choiceOn : styles.choice, styles.centre].join(" ")}
                    data-first={draft.size === size ? true : undefined}
                    onClick={() => finishRoom(size)}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              <button type="button" className="text-button" onClick={back}>{t("wizard.back")}</button>
            </div>
          ) : null}

          {step === "more" ? (
            <div className={styles.block}>
              <h2 className={styles.q} tabIndex={-1}>{t("wizard.moreTitle", { name: lastName })}</h2>
              <p>{t(countKey(answers.length), { count: answers.length })}</p>
              <p className={styles.hint}>{t(full ? "wizard.full" : "wizard.moreHint", { max: MAX_QUICK_ROOMS })}</p>
              <div className={styles.stack}>
                {full ? null : (
                  <button
                    type="button"
                    className="action"
                    data-first
                    onClick={() => go({ draft: BLANK, step: "name" })}
                  >
                    {t("wizard.addAnother")}
                  </button>
                )}
                <button
                  type="button"
                  className={full ? "action" : styles.choice}
                  data-first={full ? true : undefined}
                  onClick={() => onDone(graphFromAnswers(answers))}
                >
                  {t("wizard.done")}
                </button>
              </div>
              <button type="button" className="text-button" onClick={back}>{t("wizard.back")}</button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
