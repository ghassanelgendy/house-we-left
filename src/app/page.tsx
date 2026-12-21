import { cookies, headers } from "next/headers";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { LandingPage } from "@/components/landing/LandingPage";
import { LOCALE_COOKIE, ensureLocale } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";
import { isLocale, localeFromAcceptLanguage } from "@/lib/i18n/locales";

/** The landing page. All of its text is rendered on the server, in the visitor's language. */
export default async function Home() {
  const stored = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale: Locale = isLocale(stored)
    ? stored
    : localeFromAcceptLanguage((await headers()).get("accept-language"));
  const initialTranslations = await ensureLocale(locale);
  return (
    <LocaleProvider initial={locale} initialTranslations={initialTranslations}>
      <LandingPage locale={locale} />
    </LocaleProvider>
  );
}
