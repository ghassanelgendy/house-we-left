"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Locale } from "@/lib/plan/types";
import { LOCALE_COOKIE, dirOf, ensureLocale, registerLocale, translate } from "@/lib/i18n";
import type { Translations } from "@/lib/i18n/translations/types";
import { LOCALES, localeOf } from "@/lib/i18n/locales";

type Ctx = { locale: Locale; setLocale: (l: Locale) => void };
const LocaleContext = createContext<Ctx>({ locale: "en", setLocale: () => {} });

export function LocaleProvider({
  initial,
  initialTranslations,
  children,
}: {
  initial: Locale;
  initialTranslations?: Translations;
  children: React.ReactNode;
}) {
  if (initialTranslations) registerLocale(initial, initialTranslations);
  const [locale, setLocaleState] = useState<Locale>(initial);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dirOf(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    if (next === "en" || next === "ar") {
      setLocaleState(next);
      return;
    }
    void ensureLocale(next).then(() => setLocaleState(next));
  }, []);

  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Ctx {
  return useContext(LocaleContext);
}

/** `t("walk.next")`, with optional `{name}` style variables. */
export function useT(): (key: string, vars?: Record<string, string | number>) => string {
  const { locale } = useLocale();
  return useCallback((key, vars) => translate(locale, key, vars), [locale]);
}

/** The language picker: every language by its own name. `onChanged` runs after the choice is stored. */
export function LanguagePicker({ onChanged }: { onChanged?: () => void }) {
  const { locale, setLocale } = useLocale();
  const t = useT();
  return (
    <select
      className="lang-toggle lang-select"
      aria-label={t("common.language")}
      value={locale}
      onChange={(e) => {
        setLocale(localeOf(e.target.value));
        onChanged?.();
      }}
    >
      {LOCALES.map((l) => (
        <option key={l.code} value={l.code} lang={l.code}>
          {l.name}
        </option>
      ))}
    </select>
  );
}

export function LanguageSwitch() {
  return <LanguagePicker />;
}
