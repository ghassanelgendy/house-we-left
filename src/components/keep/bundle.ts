/**
 * What goes into "Download everything", worked out without a browser: file
 * names, the plan drawings and the README. ExportButton adds the media bytes.
 */
import { translate } from "../../lib/i18n/index.ts";
import { planToSvg } from "../../lib/plan/svg.ts";
import type { House, Pin } from "../../lib/plan/types.ts";

const EXTENSIONS: Record<string, string> = {
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/webm": "webm",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/svg+xml": "svg",
};

/** Text usable as a file name on every system: no path or reserved characters, not too long. */
export function safeFileName(text: string, fallback: string): string {
  const cleaned = text
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s.-]+|[\s.-]+$/g, "");
  const cut = [...cleaned].slice(0, 60).join("").trim();
  return cut === "" ? fallback : cut;
}

/** The file extension for a pin's media: from its type, else from its key, else "bin". */
export function mediaExtension(pin: Pick<Pin, "mediaType" | "mediaKey">): string {
  const type = (pin.mediaType ?? "").split(";")[0]!.trim().toLowerCase();
  const known = EXTENSIONS[type];
  if (known) return known;
  const fromKey = /\.([a-z0-9]{1,5})$/i.exec(pin.mediaKey ?? "")?.[1];
  return fromKey ? fromKey.toLowerCase() : "bin";
}

/** Where a pin's photo or recording goes in the archive. */
export function mediaPath(pin: Pin): string {
  return `media/${safeFileName(pin.id, "memory")}.${mediaExtension(pin)}`;
}

/** Pins whose media should be fetched. */
export function pinsWithMedia(house: House): Pin[] {
  return house.pins.filter((p) => p.kind !== "text" && typeof p.mediaKey === "string" && p.mediaKey !== "");
}

/** One drawing per version, named after its member; repeated names get a number. */
export function planFiles(house: House): { name: string; text: string }[] {
  const used = new Set<string>();
  return house.versions.map((version, i) => {
    const member = house.members.find((m) => m.id === version.memberId);
    const base = `plan-${safeFileName(member?.displayName ?? version.memberId, `version-${i + 1}`)}`;
    let name = `${base}.svg`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}-${n}.svg`;
    used.add(name.toLowerCase());
    const title = member ? `${house.title}: ${member.displayName}` : house.title;
    return { name, text: planToSvg(version.plan, { title, locale: house.locale }) };
  });
}

/** The archive's own name. */
export function zipName(house: House): string {
  return `${safeFileName(house.title, "house")}.zip`;
}

/** README.txt in English, then Arabic. `missing` lists archive paths that could not be fetched. */
export function readmeText(house: House, plans: string[], missing: string[], date: Date): string {
  const lines: string[] = [];
  for (const locale of ["en", "ar"] as const) {
    const day = date.toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
    const t = (key: string, vars?: Record<string, string | number>) => translate(locale, `keep.${key}`, vars);
    lines.push(t("readmeTitle", { title: house.title, date: day }), "");
    lines.push(`- ${t("readmeHouse")}`);
    lines.push(`- ${t("readmePlans")}`);
    for (const plan of plans) lines.push(`    ${plan}`);
    lines.push(`- ${t("readmeMedia")}`);
    if (missing.length > 0) {
      lines.push("", t("readmeMissing"));
      for (const path of missing) lines.push(`    ${path}`);
    }
    lines.push("", t("readmeVoices"), "", "");
  }
  return lines.join("\r\n").trimEnd() + "\r\n";
}

/** The version to print: the visitor's own, else the owner's, else the first. */
export function printedVersion(house: House, memberId: string | null): House["versions"][number] | undefined {
  const owner = house.members.find((m) => m.role === "owner")?.id;
  return (
    house.versions.find((v) => v.memberId === memberId)
    ?? house.versions.find((v) => v.memberId === owner)
    ?? house.versions[0]
  );
}

/** The print page's address for a house. */
export function printHref(
  house: Pick<House, "id">, mode: "demo" | "local" | "cloud", memberId: string | undefined, share?: string,
): string {
  const q = new URLSearchParams({ house: house.id, mode });
  if (memberId) q.set("member", memberId);
  if (share) q.set("share", share);
  return `/print?${q.toString()}`;
}

/** A share link worth printing: an http(s) URL on the given origin, at most 600 characters. */
export function validShareUrl(raw: string | undefined | null, origin: string): string | null {
  const text = (raw ?? "").trim();
  if (text === "" || text.length > 600) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin === origin ? url.toString() : null;
  } catch {
    return null;
  }
}
