/**
 * Choosing how the browser records a voice note, and small helpers around
 * recordings. Pure: the browser's checks are passed in.
 */

/** In order of preference: AAC plays everywhere, Opus in WebM is Chrome's and Firefox's own. */
export const RECORDING_TYPES = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"] as const;

/** The first type the recorder supports, or null when it supports none of them. */
export function pickRecordingType(isTypeSupported: (type: string) => boolean): string | null {
  for (const type of RECORDING_TYPES) {
    try {
      if (isTypeSupported(type)) return type;
    } catch {
      // A browser that throws for a type does not support it.
    }
  }
  return null;
}

const EXTENSIONS: Record<string, string> = {
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/opus": "opus",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/flac": "flac",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "image/heic": "heic",
};

/** File extension (no dot) for a media type, ignoring parameters such as codecs; "bin" when unknown. */
export function extensionFor(mimeType: string): string {
  const base = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  return EXTENSIONS[base] ?? "bin";
}

/** The audio type a file name suggests, for pickers that report no type; null when unknown. */
export function audioTypeFromName(name: string): string | null {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (!ext) return null;
  const byExt: Record<string, string> = {
    m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", mp3: "audio/mpeg", webm: "audio/webm",
    ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac",
  };
  return byExt[ext] ?? null;
}

/** "0:21", "4:59", "12:03". Negative or broken values read as 0:00. */
export function formatDuration(sec: number): string {
  const whole = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * True for the browsers built into social and chat apps, where the
 * microphone is often unavailable; the visitor is told to open the page in
 * Safari or Chrome instead.
 */
export function isInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|Snapchat|musical_ly|TikTok|Twitter|LinkedInApp|GSA\/|; wv\)/i.test(userAgent);
}
