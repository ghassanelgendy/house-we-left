"use client";

import Link from "next/link";
import { HomeLink } from "@/components/i18n/HomeLink";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { EMPTY_PLAN } from "@/components/keep/emptyPlan";
import styles from "@/components/keep/pages.module.css";
import { PlanView } from "@/components/plan/PlanView";

/** Any address with no page behind it. */
export function NotFoundView() {
  const { locale } = useLocale();
  const t = useT();
  return (
    <main className={styles.split}>
      <div className={styles.stage} aria-hidden="true">
        <PlanView plan={EMPTY_PLAN} locale={locale} />
      </div>
      <div className={styles.body}>
        <div className={styles.bar}>
          <HomeLink className="back-chip">{t("common.home")}</HomeLink>
          <LanguageSwitch />
        </div>
        <h1 className={styles.title}>{t("common.pageNotFoundTitle")}</h1>
        <p>{t("common.pageNotFoundBody")}</p>
        <div className={styles.links}>
          <Link className="action" href="/demo">{t("common.demoLink")}</Link>
          <Link className="text-button" href="/privacy">{t("common.privacyLink")}</Link>
        </div>
      </div>
    </main>
  );
}
