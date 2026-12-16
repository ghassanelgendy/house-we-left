/**
 * The one list of file types a photo or voice pin may carry, used by the
 * browser (before saving or uploading) and by the server (before storing and
 * when serving). Pure: no DOM, no Node.
 *
 * Only these exact types are accepted. Anything else, including every `+xml`
 * subtype (image/svg+xml, audio/x+xml) and every type a browser could render
 * as a document, is refused. A type may carry parameters (such as
 * `;codecs=opus`, or `;codecs=mp4a.40.2` from Chrome's MP4 recorder) only on
 * audio/webm, audio/ogg, video/webm, audio/mp4 and video/mp4.
 */

export type MediaKind = "photo" | "voice";

/** How the first bytes of a file of that type must look. */
export type MediaFamily = "jpeg" | "png" | "gif" | "webp" | "isobmff" | "webm" | "ogg" | "mp3" | "aac" | "wav";

export const PHOTO_TYPES = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "isobmff",
  "image/heif": "isobmff",
} as const satisfies Record<string, MediaFamily>;

export const VOICE_TYPES = {
  "audio/mp4": "isobmff",
  "audio/x-m4a": "isobmff",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  // Some browsers label an audio-only recording as video.
  "video/webm": "webm",
  "video/mp4": "isobmff",
} as const satisfies Record<string, MediaFamily>;

/** Base types that may carry parameters such as `;codecs=opus`. */
const PARAM_TYPES: ReadonlySet<string> = new Set(["audio/webm", "audio/ogg", "video/webm", "audio/mp4", "video/mp4"]);

const ALL: Record<string, MediaFamily> = { ...PHOTO_TYPES, ...VOICE_TYPES };

/** The `accept` attribute for the photo and audio file pickers. */
export const PHOTO_ACCEPT = Object.keys(PHOTO_TYPES).join(",");
export const VOICE_ACCEPT = Object.keys(VOICE_TYPES).filter((t) => t.startsWith("audio/")).join(",");

/** Bytes of the file's start that `matchesMagic` looks at. */
export const MAGIC_BYTES = 16;

const PARAM = /^[a-z0-9-]+=(?:[a-z0-9.,-]+|"[a-z0-9., -]+")$/;

/**
 * The cleaned type (lowercase, no spaces) when it is on the list, or null.
 * `kind` narrows it to photo or voice types.
 */
export function allowedMediaType(raw: string, kind?: MediaKind): string | null {
  if (typeof raw !== "string" || raw.length > 100) return null;
  const parts = raw.toLowerCase().split(";").map((p) => p.trim());
  const base = parts[0] ?? "";
  const list: Record<string, MediaFamily> = kind === "photo" ? PHOTO_TYPES : kind === "voice" ? VOICE_TYPES : ALL;
  if (!Object.hasOwn(list, base)) return null;
  const params = parts.slice(1);
  if (params.length === 0) return base;
  if (!PARAM_TYPES.has(base)) return null;
  if (params.some((p) => !PARAM.test(p))) return null;
  return [base, ...params].join(";");
}

/** The family of an allowed type, or null. */
export function mediaFamily(type: string): MediaFamily | null {
  const clean = allowedMediaType(type);
  if (!clean) return null;
  return ALL[clean.split(";")[0] as string] ?? null;
}

function ascii(bytes: Uint8Array, at: number, text: string): boolean {
  if (bytes.length < at + text.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[at + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/** True when the file's first bytes look like a file of `family`. */
export function familyMatches(family: MediaFamily, bytes: Uint8Array): boolean {
  const b0 = bytes[0] ?? -1;
  const b1 = bytes[1] ?? -1;
  switch (family) {
    case "jpeg":
      return b0 === 0xff && b1 === 0xd8 && bytes[2] === 0xff;
    case "png":
      return b0 === 0x89 && ascii(bytes, 1, "PNG");
    case "gif":
      return ascii(bytes, 0, "GIF8");
    case "webp":
      return ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP");
    case "wav":
      return ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WAVE");
    case "isobmff":
      return ascii(bytes, 4, "ftyp");
    case "webm":
      return b0 === 0x1a && b1 === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    case "ogg":
      return ascii(bytes, 0, "OggS");
    case "mp3":
      // An ID3 tag, or an MPEG audio frame sync (11 set bits).
      return ascii(bytes, 0, "ID3") || (b0 === 0xff && (b1 & 0xe0) === 0xe0);
    case "aac":
      // ADTS (FFF1 / FFF9), possibly behind an ID3 tag.
      return ascii(bytes, 0, "ID3") || (b0 === 0xff && (b1 & 0xf6) === 0xf0);
  }
}

/** True when `type` is allowed and the file's first bytes match it. */
export function matchesMagic(type: string, bytes: Uint8Array): boolean {
  const family = mediaFamily(type);
  return family !== null && familyMatches(family, bytes);
}
