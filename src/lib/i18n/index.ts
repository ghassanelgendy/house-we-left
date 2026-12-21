import type { Locale } from "./locales.ts";
import type { Translations } from "./translations/types.ts";
import { common } from "./dict/common.ts";
import { landing } from "./dict/landing.ts";
import { walk } from "./dict/walk.ts";
import { layers } from "./dict/layers.ts";
import { editor } from "./dict/editor.ts";
import { wizard } from "./dict/wizard.ts";
import { pins } from "./dict/pins.ts";
import { build } from "./dict/build.ts";
import { account } from "./dict/account.ts";
import { share } from "./dict/share.ts";
import { describe } from "./dict/describe.ts";
import { privacy } from "./dict/privacy.ts";
import { keep } from "./dict/keep.ts";
import { errors } from "./dict/errors.ts";
import { tour } from "./dict/tour.ts";
import { chat } from "./dict/chat.ts";
import { es } from "./translations/es.ts";
import { fr } from "./translations/fr.ts";
import { tr } from "./translations/tr.ts";
import { fa } from "./translations/fa.ts";
import { ur } from "./translations/ur.ts";
import { hi } from "./translations/hi.ts";
import { isErrorCode } from "../errorCodes.ts";

/**
 * Each feature area owns one file in ./dict with the shape
 * `{ en: {...}, ar: {...} }`. Keys are used as "<area>.<key>".
 * The other languages live whole in ./translations (one file each). A key
 * missing in any language falls back to English; a missing key returns the key.
 */
export type Dict = { en: Record<string, string>; ar: Record<string, string> };

export const areas: Record<string, Dict> = {
  common, landing, walk, layers, editor, wizard, pins, build, account, share, describe, privacy, keep, errors, tour, chat,
};

const others: Partial<Record<Locale, Translations>> = { es, fr, tr, fa, ur, hi };

export function translate(
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const dot = key.indexOf(".");
  const area = areas[key.slice(0, dot)];
  const name = key.slice(dot + 1);
  const own = locale === "en" || locale === "ar" ? area?.[locale]?.[name] : others[locale]?.[key.slice(0, dot)]?.[name];
  let text = own ?? area?.en?.[name] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}

/**
 * The reader's sentence for a stable error code from the API
 * (src/lib/errorCodes.ts); a general sentence for anything else, so the
 * server's English text is never shown as it is.
 */
export function errorText(locale: Locale, code: unknown): string {
  return translate(locale, isErrorCode(code) ? `errors.${code}` : "errors.generic");
}

export { dirOf } from "./locales.ts";

/** Cookie that remembers the visitor's language. Read on the server in the root layout. */
export const LOCALE_COOKIE = "hwl_locale";
