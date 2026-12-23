/**
 * Every language the app speaks, in one place. A new language is one entry
 * here, one file in ./translations, and one line in ./index.ts.
 * English is the source text and the fallback for any missing key.
 */
export const LOCALES = [
  { code: "en", name: "English", dir: "ltr", intl: "en-GB" },
  { code: "ar", name: "العربية", dir: "rtl", intl: "ar-EG" },
  { code: "es", name: "Español", dir: "ltr", intl: "es-ES" },
  { code: "fr", name: "Français", dir: "ltr", intl: "fr-FR" },
  { code: "tr", name: "Türkçe", dir: "ltr", intl: "tr-TR" },
  { code: "fa", name: "فارسی", dir: "rtl", intl: "fa-IR" },
  { code: "ur", name: "اردو", dir: "rtl", intl: "ur-PK" },
  { code: "hi", name: "हिन्दी", dir: "ltr", intl: "hi-IN" },
] as const;

export type Locale = (typeof LOCALES)[number]["code"];

export const DEFAULT_LOCALE: Locale = "en";

/** The front page in a language: English at "/", the others at "/ar", "/es" and so on. */
export function homePath(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "/" : `/${locale}`;
}

/** hreflang entries for the front page. */
export function languageAlternates(): Record<string, string> {
  return { ...Object.fromEntries(LOCALES.map((l) => [l.code, homePath(l.code)])), "x-default": "/" };
}

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some((l) => l.code === value);
}

/** A stored or typed language code as a language the app has; English for anything else. */
export function localeOf(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/**
 * Picks the highest-priority supported language from an HTTP `Accept-Language`
 * header (e.g. `"fr-CA,fr;q=0.9,en;q=0.8"` → `"fr"`). Falls back to English.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const ranked = header
    .split(",")
    .map((part, index) => {
      const [rawTag, ...params] = part.trim().split(";");
      const tag = rawTag?.trim().toLowerCase() ?? "";
      const qParam = params.find((p) => p.trim().toLowerCase().startsWith("q="));
      const q = qParam ? Number.parseFloat(qParam.trim().slice(2)) : 1;
      return { tag, q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((item) => item.tag.length > 0 && item.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const { tag } of ranked) {
    const primary = tag.split("-")[0];
    if (isLocale(primary)) return primary;
  }
  return DEFAULT_LOCALE;
}

function entry(locale: Locale) {
  return LOCALES.find((l) => l.code === locale) ?? LOCALES[0];
}

export function dirOf(locale: Locale): "ltr" | "rtl" {
  return entry(locale).dir;
}

export function isRtl(locale: Locale): boolean {
  return dirOf(locale) === "rtl";
}

/** The language's own name, for the picker. */
export function localeName(locale: Locale): string {
  return entry(locale).name;
}

/** The tag `Intl` formats dates and lists with. */
export function intlTag(locale: Locale): string {
  return entry(locale).intl;
}

/** What goes between names in a list: the Arabic comma for Arabic-script languages. */
export function listSeparator(locale: Locale): string {
  return isRtl(locale) ? "، " : ", ";
}
