import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { HomeLink } from "@/components/i18n/HomeLink";
import { ServerLanguageSwitch } from "@/components/keep/ServerLanguageSwitch";
import styles from "@/components/keep/pages.module.css";
import { APP_NAME } from "@/lib/brand";
import { LOCALE_COOKIE, ensureLocale, translate } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";
import { localeOf } from "@/lib/i18n/locales";

async function readLocale(): Promise<Locale> {
  const locale = localeOf((await cookies()).get(LOCALE_COOKIE)?.value);
  await ensureLocale(locale);
  return locale;
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await readLocale();
  return {
    title: `${translate(locale, "privacy.metaTitle")} | ${APP_NAME}`,
    description: translate(locale, "privacy.metaDescription"),
  };
}

/** Paragraph keys of a section that exist in the dictionary, in order. */
function keysOf(locale: Locale, section: number, prefix: "p" | "li"): string[] {
  const keys: string[] = [];
  for (let i = 1; i < 10; i++) {
    const key = `privacy.s${section}${prefix}${i}`;
    if (translate(locale, key) === key) break;
    keys.push(key);
  }
  return keys;
}

const SECTIONS = [1, 2, 3, 4, 5, 6, 7];

/** What is stored, where, who sees it, and how to take it away. Rendered on the server. */
export default async function PrivacyPage() {
  const locale = await readLocale();
  const t = (key: string) => translate(locale, key);
  return (
    <main className={styles.page}>
      <div className={styles.column}>
        <div className={styles.bar}>
          <HomeLink className="back-chip">{t("common.home")}</HomeLink>
          <ServerLanguageSwitch />
        </div>
        <header className={styles.head}>
          <h1 className={styles.title}>{t("privacy.title")}</h1>
          <p className={styles.lead}>{t("privacy.lead")}</p>
          <p className={styles.muted}>{t("privacy.updated")}</p>
        </header>
        {SECTIONS.map((n) => {
          const items = keysOf(locale, n, "li");
          return (
            <section key={n} className={styles.section} aria-labelledby={`privacy-s${n}`}>
              <h2 id={`privacy-s${n}`} className={styles.heading}>{t(`privacy.s${n}Title`)}</h2>
              {keysOf(locale, n, "p").map((key) => <p key={key}>{t(key)}</p>)}
              {items.length > 0 ? (
                <ul className={styles.list}>
                  {items.map((key) => <li key={key}>{t(key)}</li>)}
                </ul>
              ) : null}
            </section>
          );
        })}
        <div className={styles.links}>
          <Link className="action" href="/demo">{t("privacy.demo")}</Link>
          <HomeLink className="text-button">{t("privacy.back")}</HomeLink>
        </div>
      </div>
    </main>
  );
}
