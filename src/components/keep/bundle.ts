/**
 * What goes into "Download everything", worked out without a browser: file
 * names, the plan drawings and the README. ExportButton adds the media bytes.
 */
import { translate } from "../../lib/i18n/index.ts";
import { intlTag } from "../../lib/i18n/locales.ts";
import { planToSvg } from "../../lib/plan/svg.ts";
import type { ChatMessage, House, Locale, Pin } from "../../lib/plan/types.ts";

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

/** README.txt in English, then Arabic, then the house's own language if it is another. `missing` lists archive paths that could not be fetched. */
export function readmeText(house: House, plans: string[], missing: string[], date: Date, chat = false): string {
  const lines: string[] = [];
  for (const locale of [...new Set<Locale>(["en", "ar", house.locale])]) {
    const day = date.toLocaleDateString(intlTag(locale), { day: "numeric", month: "long", year: "numeric" });
    const t = (key: string, vars?: Record<string, string | number>) => translate(locale, `keep.${key}`, vars);
    lines.push(t("readmeTitle", { title: house.title, date: day }), "");
    lines.push(`- ${t("readmeHouse")}`);
    lines.push(`- ${t("readmeMemories")}`);
    if (chat) lines.push(`- ${t("readmeChat")}`);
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


export const MEDIA_CONCURRENCY = 4;

/** Runs `work` over `items` with at most `limit` promises in flight, preserving order. */
export async function mapBounded<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]!, i);
    }
  };
  const count = Math.min(Math.max(1, limit), items.length);
  await Promise.all(Array.from({ length: count }, worker));
  return results;
}

function formatTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

/** Every line of the family chat, oldest first, read a page at a time. */
export async function allChat(list: (after: string) => Promise<ChatMessage[]>): Promise<ChatMessage[]> {
  const lines = new Map<string, ChatMessage>();
  let after = new Date(0).toISOString();
  for (;;) {
    const before = lines.size;
    const page = await list(after);
    for (const line of page) lines.set(line.id, line);
    // Nothing new: the end (or a page that would only repeat itself).
    if (lines.size === before) return [...lines.values()];
    after = page[page.length - 1].createdAt;
  }
}

/** Human-readable chat.txt: when, who, what. */
export function chatText(house: House, lines: ChatMessage[]): string {
  const names = new Map(house.members.map((m) => [m.id, m.displayName]));
  return lines
    .map((l) => `${l.createdAt.slice(0, 16).replace("T", " ")} UTC  ${names.get(l.memberId) ?? "?"}: ${l.text}`)
    .join("\r\n") + "\r\n";
}

/** Human-readable memories.txt grouping all memories by room with author names and timestamps. */
export function memoriesText(house: House): string {
  const locale = house.locale;
  const lines: string[] = [translate(locale, "keep.memoriesTitle", { title: house.title }), ""];
  if (house.pins.length === 0) {
    lines.push(translate(locale, "keep.memoriesEmpty"));
    return lines.join("\r\n") + "\r\n";
  }

  const roomNames = new Map<string, string>();
  const roomOrder: string[] = [];
  for (const version of house.versions) {
    for (const room of version.plan.rooms) {
      if (!roomNames.has(room.key)) {
        roomNames.set(room.key, room.name);
        roomOrder.push(room.key);
      }
    }
  }

  const byRoom = new Map<string, Pin[]>();
  for (const pin of house.pins) {
    let list = byRoom.get(pin.roomKey);
    if (!list) {
      list = [];
      byRoom.set(pin.roomKey, list);
      if (!roomNames.has(pin.roomKey)) {
        roomNames.set(pin.roomKey, pin.roomKey);
        roomOrder.push(pin.roomKey);
      }
    }
    list.push(pin);
  }

  for (const roomKey of roomOrder) {
    const pins = byRoom.get(roomKey);
    if (!pins || pins.length === 0) continue;
    lines.push(`== ${roomNames.get(roomKey) ?? roomKey} ==`);
    for (const pin of pins) {
      const author = house.members.find((m) => m.id === pin.memberId)?.displayName ?? pin.memberId;
      const kindKey = pin.kind === "voice" ? "walk.kindVoice" : pin.kind === "photo" ? "walk.kindPhoto" : "walk.kindText";
      const kind = translate(locale, kindKey);
      lines.push(`- ${author} · ${kind} · ${formatTimestamp(pin.createdAt)}`);
      const text = pin.text.trim();
      if (text !== "") lines.push(`  ${text}`);
    }
    lines.push("");
  }

  return lines.join("\r\n").trimEnd() + "\r\n";
}
