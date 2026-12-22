"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/lib/plan/types";
import { LOCALE_COOKIE, dirOf, ensureLocale, registerLocale, translate } from "@/lib/i18n";
import type { Translations } from "@/lib/i18n/translations/types";
import { LOCALES, isLocale, localeOf } from "@/lib/i18n/locales";

type Ctx = { locale: Locale; setLocale: (l: Locale) => void };
const LocaleContext = createContext<Ctx>({ locale: "en", setLocale: () => {} });
const LOCALE_EVENT = "hwl:locale";

function detectClientLocale(): Locale {
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]+)`));
  const fromCookie = match ? decodeURIComponent(match[1]) : undefined;
  if (isLocale(fromCookie)) return fromCookie;
  const htmlLang = document.documentElement.lang;
  if (isLocale(htmlLang)) return htmlLang;
  return "en";
}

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

  // On statically prerendered routes (where RootLayout defaults to "en"),
  // sync immediately with the visitor's saved/detected locale on mount.
  useEffect(() => {
    let live = true;
    const detected = detectClientLocale();
    if (detected !== initial) {
      if (detected === "en" || detected === "ar") {
        queueMicrotask(() => {
          if (live) setLocaleState(detected);
        });
      } else {
        void ensureLocale(detected).then(() => {
          if (live) setLocaleState(detected);
        });
      }
    }
    const onSync = (e: Event) => {
      const next = (e as CustomEvent<Locale>).detail;
      if (!isLocale(next)) return;
      if (next === "en" || next === "ar") setLocaleState(next);
      else void ensureLocale(next).then(() => setLocaleState(next));
    };
    window.addEventListener(LOCALE_EVENT, onSync);
    return () => {
      live = false;
      window.removeEventListener(LOCALE_EVENT, onSync);
    };
  }, [initial]);

  // The boot script in layout.tsx has set both before the first paint. Setting them again from the
  // prerendered "en" would turn a right-to-left page around and back, so only a change is written.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    document.documentElement.lang = locale;
    document.documentElement.dir = dirOf(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    const apply = () => {
      setLocaleState(next);
      window.dispatchEvent(new CustomEvent<Locale>(LOCALE_EVENT, { detail: next }));
    };
    if (next === "en" || next === "ar") {
      apply();
      return;
    }
    void ensureLocale(next).then(apply);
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
