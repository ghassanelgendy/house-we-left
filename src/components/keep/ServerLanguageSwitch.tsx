"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { Locale } from "@/lib/plan/types";

/**
 * The language switch for a page whose words are rendered on the server: it
 * stores the choice like the usual switch, then asks the server for the page
 * again in that language.
 */
export function ServerLanguageSwitch() {
  const router = useRouter();
  const { locale, setLocale } = useLocale();
  const next: Locale = locale === "en" ? "ar" : "en";
  return (
    <button
      type="button"
      className="text-button"
      lang={next}
      onClick={() => {
        setLocale(next);
        router.refresh();
      }}
    >
      {next === "ar" ? "العربية" : "English"}
    </button>
  );
}
