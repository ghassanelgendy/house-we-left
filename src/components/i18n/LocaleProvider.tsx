"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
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

/** The language asked for last. A slower load of an earlier choice must not win over it. */
let wanted: Locale | null = null;

/** Marks the page as being in a language, and shows it if it was waiting for one. */
function markPage(locale: Locale) {
  const html = document.documentElement;
  html.lang = locale;
  html.dir = dirOf(locale);
  html.removeAttribute("data-wait");
}

/**
 * Loads a language, then tells every provider on the page, so they never disagree.
 * When it cannot be loaded, a page still waiting for it is shown in `shown`, the language it has.
 */
async function announce(next: Locale, shown?: Locale) {
  wanted = next;
  try {
    await ensureLocale(next);
  } catch {
    if (shown && wanted === next) markPage(shown);
    return;
  }
  if (wanted !== next) return;
  // The boot script in layout.tsx set these before the first paint; only a change is written here,
  // because writing the prerendered "en" first would turn a right-to-left page around and back.
  markPage(next);
  window.dispatchEvent(new CustomEvent<Locale>(LOCALE_EVENT, { detail: next }));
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

  // Static pages are prerendered in `initial`; the visitor's own language is announced on mount.
  useEffect(() => {
    const onSync = (e: Event) => {
      const next = (e as CustomEvent<Locale>).detail;
      if (isLocale(next)) setLocaleState(next);
    };
    window.addEventListener(LOCALE_EVENT, onSync);
    const detected = detectClientLocale();
    if (detected !== initial) void announce(detected, initial);
    return () => window.removeEventListener(LOCALE_EVENT, onSync);
  }, [initial]);

  const setLocale = useCallback((next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    void announce(next);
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
