"use client";

import { useMemo } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { questionsFromDiff } from "@/lib/plan/diff";
import type { House, Locale } from "@/lib/plan/types";
import styles from "./Layers.module.css";

export interface QuestionsProps {
  house: House;
  locale: Locale;
  /** Display names in the reader's language, as for `questionsFromDiff`. */
  names?: { room?: Record<string, string>; member?: Record<string, string> };
  /** When given, each question gets a button that shows its room on the plan. */
  onPick?: (roomKey: string) => void;
  /** The room's name, for that button's accessible name. */
  roomName?: (roomKey: string) => string;
}

/** The rooms relatives remember differently, put as questions to the reader. */
export function Questions({ house, locale, names, onPick, roomName }: QuestionsProps) {
  const t = useT();
  const questions = useMemo(() => questionsFromDiff(house, locale, names), [house, locale, names]);
  return (
    <section className={styles.questions}>
      <h2 className={styles.heading}>{t("layers.questionsTitle")}</h2>
      {questions.length === 0 ? (
        <p>{t("layers.questionsNone")}</p>
      ) : (
        <ul className={styles.questionList}>
          {questions.map((q) => (
            <li key={q.roomKey} className={styles.question}>
              <p className={styles.questionText}>{q.text}</p>
              {onPick ? (
                <button
                  type="button"
                  className="text-button"
                  aria-label={t("layers.showRoomAria", { room: roomName?.(q.roomKey) ?? q.roomKey })}
                  onClick={() => onPick(q.roomKey)}
                >
                  {t("layers.showRoom")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
