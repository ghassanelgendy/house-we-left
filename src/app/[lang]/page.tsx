import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { LandingPage } from "@/components/landing/LandingPage";
import { ensureLocale } from "@/lib/i18n";
import { DEFAULT_LOCALE, LOCALES, homePath, isLocale, languageAlternates } from "@/lib/i18n/locales";

type Props = { params: Promise<{ lang: string }> };

/** Only the languages the app speaks exist here; any other path is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.filter((l) => l.code !== DEFAULT_LOCALE).map((l) => ({ lang: l.code }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { alternates: { canonical: homePath(lang), languages: languageAlternates() } } : {};
}

/** The front page in one language, prerendered at build time. */
export default async function LocalisedHome({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const translations = await ensureLocale(lang);
  return (
    <LocaleProvider initial={lang} initialTranslations={translations}>
      <LandingPage locale={lang} />
    </LocaleProvider>
  );
}
