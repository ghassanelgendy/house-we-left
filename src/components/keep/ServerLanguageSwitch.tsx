"use client";

import { useRouter } from "next/navigation";
import { LanguagePicker } from "@/components/i18n/LocaleProvider";

/**
 * The language picker for a page whose words are rendered on the server: it
 * stores the choice like the usual picker, then asks the server for the page
 * again in that language.
 */
export function ServerLanguageSwitch() {
  const router = useRouter();
  return <LanguagePicker onChanged={() => router.refresh()} />;
}
