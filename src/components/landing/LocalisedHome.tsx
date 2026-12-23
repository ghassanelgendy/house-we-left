import type { Metadata } from "next";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { APP_NAME } from "@/lib/brand";
import { ensureLocale, translate } from "@/lib/i18n";
import { dirOf, homePath, languageAlternates } from "@/lib/i18n/locales";
import type { Locale } from "@/lib/plan/types";
import { LandingPage } from "./LandingPage";

export async function homeMetadata(lang: Locale): Promise<Metadata> {
  await ensureLocale(lang);
  return {
    title: `${APP_NAME}: ${translate(lang, "landing.h1a")} ${translate(lang, "landing.h1b")}`,
    description: translate(lang, "landing.lead"),
    alternates: { canonical: homePath(lang), languages: languageAlternates() },
  };
}

/** The front page in one language, prerendered at build time. */
export async function LocalisedHome({ lang }: { lang: Locale }) {
  const translations = await ensureLocale(lang);
  return (
    <LocaleProvider initial={lang} initialTranslations={translations}>
      {/* For readers that do not run scripts: the boot script sets the same on <html>. */}
      <div lang={lang} dir={dirOf(lang)}>
        <LandingPage locale={lang} />
      </div>
    </LocaleProvider>
  );
}
