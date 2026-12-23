"use client";

import Link from "next/link";
import { HomeLink } from "@/components/i18n/HomeLink";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { EMPTY_PLAN } from "@/components/keep/emptyPlan";
import styles from "@/components/keep/pages.module.css";
import { PlanView } from "@/components/plan/PlanView";

/**
 * Shown when a page fails while rendering. It says what happened in words
 * and never shows the error itself.
 */
export default function ErrorPage({ retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  const t = useT();
  const { locale } = useLocale();
  const again = retry ?? reset;
  return (
    <main className={styles.split}>
      <div className={styles.stage} aria-hidden="true">
        <PlanView plan={EMPTY_PLAN} locale={locale} />
      </div>
      <div className={styles.body}>
        <div className={styles.bar}>
          <HomeLink className="text-button">{t("common.home")}</HomeLink>
          <LanguageSwitch />
        </div>
        <h1 className={styles.title}>{t("common.pageErrorTitle")}</h1>
        <p role="alert">{t("common.pageErrorBody")}</p>
        <div className={styles.links}>
          {again ? (
            <button type="button" className="action" onClick={() => again()}>{t("common.retry")}</button>
          ) : null}
          <Link className="text-button" href="/demo">{t("common.demoLink")}</Link>
          <HomeLink className="text-button">{t("common.home")}</HomeLink>
        </div>
      </div>
    </main>
  );
}
