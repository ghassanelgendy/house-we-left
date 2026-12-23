import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LocalisedHome, homeMetadata } from "@/components/landing/LocalisedHome";
import { DEFAULT_LOCALE, LOCALES, isLocale } from "@/lib/i18n/locales";

type Props = { params: Promise<{ lang: string }> };

/** Only the languages the app speaks exist here; any other path is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.filter((l) => l.code !== DEFAULT_LOCALE).map((l) => ({ lang: l.code }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? homeMetadata(lang) : {};
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <LocalisedHome lang={lang} />;
}
