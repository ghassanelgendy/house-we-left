import { cookies } from "next/headers";
import { LandingPage } from "@/components/landing/LandingPage";
import { LOCALE_COOKIE } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";

/** The landing page. All of its text is rendered on the server, in the visitor's language. */
export default async function Home() {
  const stored = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale: Locale = stored === "ar" ? "ar" : "en";
  return <LandingPage locale={locale} />;
}
