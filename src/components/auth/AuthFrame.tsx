"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { EMPTY_PLAN } from "@/components/keep/emptyPlan";
import { PlanView } from "@/components/plan/PlanView";
import styles from "./auth.module.css";

/**
 * The account pages keep the app's split: a small unnamed plan on the
 * green-black stage, the words on paper. The drawing is decoration only.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  return (
    <main className={styles.split} lang={locale}>
      <div className={styles.stage} aria-hidden="true">
        <PlanView plan={EMPTY_PLAN} locale={locale} />
      </div>
      <div className={styles.page}>{children}</div>
    </main>
  );
}
