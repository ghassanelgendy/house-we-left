import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { EMPTY_PLAN } from "@/components/keep/emptyPlan";
import { ServerLanguageSwitch } from "@/components/keep/ServerLanguageSwitch";
import styles from "@/components/keep/pages.module.css";
import { PlanView } from "@/components/plan/PlanView";
import { APP_NAME } from "@/lib/brand";
import { LOCALE_COOKIE, translate } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";

export const metadata: Metadata = { title: `Page not found | ${APP_NAME}` };

/** Any address with no page behind it. */
export default async function NotFound() {
  const locale: Locale = (await cookies()).get(LOCALE_COOKIE)?.value === "ar" ? "ar" : "en";
  const t = (key: string) => translate(locale, key);
  return (
    <main className={styles.split}>
      <div className={styles.stage} aria-hidden="true">
        <PlanView plan={EMPTY_PLAN} locale={locale} />
      </div>
      <div className={styles.body}>
        <div className={styles.bar}>
          <Link className="text-button" href="/">{t("common.home")}</Link>
          <ServerLanguageSwitch />
        </div>
        <h1 className={styles.title}>{t("common.pageNotFoundTitle")}</h1>
        <p>{t("common.pageNotFoundBody")}</p>
        <div className={styles.links}>
          <Link className="action" href="/demo">{t("common.demoLink")}</Link>
          <Link className="text-button" href="/">{t("common.home")}</Link>
          <Link className="text-button" href="/privacy">{t("common.privacyLink")}</Link>
        </div>
      </div>
    </main>
  );
}
