import { EMPTY_PLAN } from "@/components/keep/emptyPlan";
import { PlanView } from "@/components/plan/PlanView";
import type { Locale } from "@/lib/plan/types";
import styles from "./StageEmpty.module.css";

/**
 * The stage before any room exists: a faint unnamed plan where the house will
 * be drawn, and the sentence that says so. On a phone only the sentence stays,
 * and the stage gives its height to the questions (see `.stage-empty` in globals.css).
 */
export function StageEmpty({ text, locale }: { text: string; locale: Locale }) {
  return (
    <figure className={`stage-empty ${styles.empty}`}>
      <div className={styles.plan} aria-hidden="true">
        <PlanView plan={EMPTY_PLAN} locale={locale} />
      </div>
      <figcaption className={styles.caption}>{text}</figcaption>
    </figure>
  );
}
