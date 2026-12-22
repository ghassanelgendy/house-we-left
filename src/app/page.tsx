import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/LandingPage";
import { languageAlternates } from "@/lib/i18n/locales";

export const metadata: Metadata = { alternates: { canonical: "/", languages: languageAlternates() } };

/** The front page in English, prerendered. Other languages live at /ar, /es and so on. */
export default function Home() {
  return <LandingPage locale="en" />;
}
