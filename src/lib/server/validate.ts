/**
 * Hand-written parsers for every request body the API accepts. Each returns
 * the cleaned value or a plain-English error; nothing here trusts a type the
 * client claims. Pure, so the same rules are tested without a server.
 */
import { isLocale } from "../i18n/locales.ts";
import { validatePlan } from "../plan/graph.ts";
import { CHAT_HOUSE, MAX_CHAT_TEXT } from "../plan/types.ts";
import type { Locale, Pin, Plan, PlanVersion } from "../plan/types.ts";
import { allowedMediaType, matchesMagic } from "../media/mediaTypes.ts";
import { MAX_MEDIA_BYTES, MAX_VOICE_SECONDS } from "../store/types.ts";

export const MAX_TITLE = 80;
export const MAX_NAME = 60;
export const MAX_PIN_TEXT = 1000;
export const MAX_ROOM_KEY = 64;
export const MAX_MEDIA_TYPE = 100;
/**
 * The plan's compact JSON may be at most this many bytes (48 KiB). The
 * database also checks `octet_length(plan::text) < 65536`, but jsonb's text
 * form adds a space after every `:` and `,`, so it is larger than compact
 * JSON. Keeping the app's own cap well below means the app's 413 is always
 * the one a person sees, never a database error.
 */
export const MAX_PLAN_BYTES = 48 * 1024;
/** A JSON request body larger than this is refused before parsing. */
export const MAX_JSON_BYTES = 200 * 1024;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string; status: 400 | 413 | 415 };

const SOURCES: readonly PlanVersion["source"][] = ["ai", "wizard", "manual"];
const PIN_KINDS: readonly Pin["kind"][] = ["text", "photo", "voice"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;

type Obj = Record<string, unknown>;

function fail<T>(error: string, status: 400 | 413 | 415 = 400): Parsed<T> {
  return { ok: false, error, status };
}

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** A lowercase UUID, or null. */
export function uuidOf(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const lower = v.toLowerCase();
  return UUID.test(lower) ? lower : null;
}

/** Trimmed text of 1..max characters (counted as code points), or null. */
function textOf(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const trimmed = v.trim().replace(/\s+/g, " ");
  const length = [...trimmed].length;
  return length >= 1 && length <= max ? trimmed : null;
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** Validates a whole plan with the editor's own validator and the size cap. */
export function parsePlan(v: unknown): Parsed<Plan> {
  const checked = validatePlan(v);
  if (!checked.ok) return fail(`The plan is not valid: ${checked.errors[0] ?? "unknown problem"}.`);
  if (byteLength(JSON.stringify(checked.plan)) > MAX_PLAN_BYTES) {
    return fail("The plan is too large to save.", 413);
  }
  return { ok: true, value: checked.plan };
}

function parseSource(v: unknown): PlanVersion["source"] | null {
  return typeof v === "string" && (SOURCES as readonly string[]).includes(v) ? (v as PlanVersion["source"]) : null;
}

function parseLocale(v: unknown): Locale | null {
  return isLocale(v) ? v : null;
}

/**
 * An optional creation time kept from a house or pin moved from this
 * browser: used when it is a valid ISO time not after `now`; otherwise null
 * (the database then uses now()).
 */
export function pastTimeOf(v: unknown, now: Date = new Date()): string | null {
  if (typeof v !== "string" || !ISO_TIME.test(v)) return null;
  const at = Date.parse(v);
  if (!Number.isFinite(at) || at > now.getTime()) return null;
  return new Date(at).toISOString();
}

/** Optional client-made id: absent is fine, present must be a UUID. */
function optionalId(body: Obj, key: string): { ok: true; id: string | null } | { ok: false } {
  if (body[key] === undefined || body[key] === null) return { ok: true, id: null };
  const id = uuidOf(body[key]);
  return id ? { ok: true, id } : { ok: false };
}

export interface CreateHouseBody {
  /** Client-made ids, so moving a local house can be retried. */
  id: string | null;
  memberId: string | null;
  versionId: string | null;
  title: string;
  locale: Locale;
  ownerName: string;
  plan: Plan;
  source: PlanVersion["source"];
  /** Kept from a moved house, or null. */
  createdAt: string | null;
}

export function parseCreateHouse(body: unknown): Parsed<CreateHouseBody> {
  if (!isObj(body)) return fail("The request must be a JSON object.");
  const ids: Record<"id" | "memberId" | "versionId", string | null> = { id: null, memberId: null, versionId: null };
  for (const key of ["id", "memberId", "versionId"] as const) {
    const got = optionalId(body, key);
    if (!got.ok) return fail(`"${key}" must be a UUID.`);
    ids[key] = got.id;
  }
  const title = textOf(body.title, MAX_TITLE);
  if (!title) return fail(`The house needs a name of 1 to ${MAX_TITLE} characters.`);
  const locale = parseLocale(body.locale);
  if (!locale) return fail('The language must be "en" or "ar".');
  const ownerName = textOf(body.ownerName, MAX_NAME);
  if (!ownerName) return fail(`Your name must be 1 to ${MAX_NAME} characters.`);
  const source = parseSource(body.source);
  if (!source) return fail('The plan source must be "ai", "wizard" or "manual".');
  const plan = parsePlan(body.plan);
  if (!plan.ok) return plan;
  return {
    ok: true,
    value: { ...ids, title, locale, ownerName, plan: plan.value, source, createdAt: pastTimeOf(body.createdAt) },
  };
}

export function parseRename(body: unknown): Parsed<{ title: string }> {
  if (!isObj(body)) return fail("The request must be a JSON object.");
  const title = textOf(body.title, MAX_TITLE);
  if (!title) return fail(`The house needs a name of 1 to ${MAX_TITLE} characters.`);
  return { ok: true, value: { title } };
}

export function parseVersion(body: unknown): Parsed<{ plan: Plan; source: PlanVersion["source"] }> {
  if (!isObj(body)) return fail("The request must be a JSON object.");
  const source = parseSource(body.source);
  if (!source) return fail('The plan source must be "ai", "wizard" or "manual".');
  const plan = parsePlan(body.plan);
  if (!plan.ok) return plan;
  return { ok: true, value: { plan: plan.value, source } };
}

export interface PinBody {
  /** Client-made id, so a retried upload does not add the pin twice. */
  id: string | null;
  roomKey: string;
  u: number;
  v: number;
  /** The author the client claims; must be the caller's own member id when given. */
  memberId: string | null;
  kind: Pin["kind"];
  text: string;
  durationSec: number | null;
  consent: boolean;
  /** Kept from a moved pin, or null. */
  createdAt: string | null;
}

function unit(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;
}

/** The pin's fields, without its media. */
export function parsePin(body: unknown): Parsed<PinBody> {
  if (!isObj(body)) return fail("The pin must be a JSON object.");
  const id = optionalId(body, "id");
  if (!id.ok) return fail('"id" must be a UUID.');
  const memberId = optionalId(body, "memberId");
  if (!memberId.ok) return fail('"memberId" must be a UUID.');
  const roomKey = typeof body.roomKey === "string" ? body.roomKey : "";
  if (roomKey.length < 1 || roomKey.length > MAX_ROOM_KEY || /[\u0000-\u001f]/.test(roomKey)) {
    return fail("The pin needs a room.");
  }
  const u = unit(body.u);
  const v = unit(body.v);
  if (u === null || v === null) return fail("The pin must sit inside its room (u and v from 0 to 1).");
  const kind = typeof body.kind === "string" && (PIN_KINDS as readonly string[]).includes(body.kind)
    ? (body.kind as Pin["kind"])
    : null;
  if (!kind) return fail("The pin must be text, a photo or a voice note.");
  if (typeof body.text !== "string") return fail("The pin needs text (it may be empty for a photo or a voice note).");
  const text = body.text.trim();
  if (text.length > MAX_PIN_TEXT) return fail(`The text is longer than ${MAX_PIN_TEXT} characters.`);
  if (kind === "text" && text === "") return fail("A text pin needs some text.");
  if (typeof body.consent !== "boolean") return fail("The pin must say whether the speaker agreed.");
  let durationSec: number | null = null;
  if (body.durationSec !== undefined && body.durationSec !== null) {
    if (typeof body.durationSec !== "number" || !Number.isFinite(body.durationSec) || body.durationSec < 0) {
      return fail("The length of the recording must be a number of seconds.");
    }
    durationSec = body.durationSec;
  }
  if (kind === "voice") {
    if (!body.consent) return fail("A voice note needs the speaker's agreement.");
    if (durationSec !== null && durationSec > MAX_VOICE_SECONDS) {
      return fail(`A voice note can be at most ${MAX_VOICE_SECONDS} seconds long.`);
    }
  }
  if (kind !== "voice" && durationSec !== null) return fail("Only a voice note has a length.");
  return {
    ok: true,
    value: {
      id: id.id, roomKey, u, v, memberId: memberId.id, kind, text, durationSec,
      consent: body.consent, createdAt: pastTimeOf(body.createdAt),
    },
  };
}

/** The media sent with a pin: its declared type, its size and its first bytes. */
export interface MediaFacts {
  type: string;
  size: number;
  /** The file's first bytes (MAGIC_BYTES of them), checked against the type. */
  head: Uint8Array;
}

/**
 * Checks that the pin's kind and its file fit together: the type must be on
 * the exact list in media/mediaTypes.ts and the file must start the way such
 * a file does. Returns the media type to store; 415 otherwise.
 */
export function checkPinMedia(pin: PinBody, media: MediaFacts | null): Parsed<string | null> {
  if (pin.kind === "text") {
    return media ? fail("A text pin cannot carry a photo or a recording.") : { ok: true, value: null };
  }
  if (!media || media.size === 0) {
    return fail(pin.kind === "photo" ? "A photo pin needs a photo." : "A voice pin needs a recording.");
  }
  if (media.size > MAX_MEDIA_BYTES) return fail("The file is larger than 4 MB.", 413);
  const notIt = pin.kind === "photo"
    ? "The file is not a picture this app can keep (JPEG, PNG, WebP, GIF or HEIC)."
    : "The file is not a sound recording this app can keep (M4A, AAC, MP3, Ogg, WebM or WAV).";
  const type = media.type.length <= MAX_MEDIA_TYPE ? allowedMediaType(media.type.trim(), pin.kind) : null;
  if (!type) return fail(notIt, 415);
  if (!matchesMagic(type, media.head)) return fail(`${notIt} Its contents do not match its type.`, 415);
  return { ok: true, value: type };
}

export function parseInviteCreate(body: unknown): Parsed<{ houseId: string }> {
  if (!isObj(body)) return fail("The request must be a JSON object.");
  const houseId = uuidOf(body.houseId);
  if (!houseId) return fail("Which house is the link for?");
  return { ok: true, value: { houseId } };
}

export type JoinCred = { token: string; partyCode?: undefined } | { token?: undefined; partyCode: string };

export type JoinBody =
  | (JoinCred & { name: string; memberId: null })
  | (JoinCred & { name: null; memberId: string });

const TOKEN = /^[A-Za-z0-9_-]{22}$/;
const PARTY_CODE = /^[0-9]{5}$/;

export function parsePartyCode(body: unknown): Parsed<string> {
  if (!isObj(body)) return fail("The request must be a JSON object.");
  if (typeof body.code !== "string" || !PARTY_CODE.test(body.code.trim())) {
    return fail("Enter the 5-digit party code.");
  }
  return { ok: true, value: body.code.trim() };
}

export function parseJoin(body: unknown): Parsed<JoinBody> {
  if (!isObj(body)) return fail("The request must be a JSON object.");
  const hasToken = typeof body.token === "string" && body.token.length > 0;
  const hasCode = typeof body.partyCode === "string" && body.partyCode.trim().length > 0;
  if (hasToken === hasCode) return fail("This invite link or party code is not complete.");
  let cred: JoinCred;
  if (hasToken) {
    if (!TOKEN.test(body.token as string)) return fail("This invite link is not complete.");
    cred = { token: body.token as string };
  } else {
    const code = (body.partyCode as string).trim();
    if (!PARTY_CODE.test(code)) return fail("Enter the 5-digit party code.");
    cred = { partyCode: code };
  }
  const hasMember = body.memberId !== undefined && body.memberId !== null;
  const hasName = body.name !== undefined && body.name !== null;
  if (hasMember === hasName) return fail("Choose your name from the list, or type it.");
  if (hasMember) {
    const memberId = uuidOf(body.memberId);
    if (!memberId) return fail("That name is not in this house.");
    return { ok: true, value: { ...cred, name: null, memberId } };
  }
  const name = textOf(body.name, MAX_NAME);
  if (!name) return fail(`Your name must be 1 to ${MAX_NAME} characters.`);
  return { ok: true, value: { ...cred, name, memberId: null } };
}

/** A media key as the API hands it out: `<houseId>/<uuid>`. */
export function parseMediaKey(key: unknown): { houseId: string; key: string } | null {
  if (typeof key !== "string") return null;
  const parts = key.split("/");
  if (parts.length !== 2) return null;
  const houseId = uuidOf(parts[0]);
  const id = uuidOf(parts[1]);
  return houseId && id ? { houseId, key: `${houseId}/${id}` } : null;
}

export type ByteRange = { start: number; end: number };

/**
 * One `Range: bytes=...` range against an object of `size` bytes.
 * null: no usable header (send the whole object); "unsatisfiable": answer 416.
 */
export function parseRange(header: string | null, size: number): ByteRange | null | "unsatisfiable" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null; // several ranges or junk: send it all
  if (size === 0) return "unsatisfiable";
  if (m[1] === "") {
    const suffix = Number(m[2]);
    if (suffix === 0) return "unsatisfiable";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || end < start) return "unsatisfiable";
  return { start, end };
}

export interface ChatBody { id: string | null; roomKey: string; text: string }

/** One chat line: an optional client id (makes a retry safe), the room and the text. */
export function parseChat(body: unknown): Parsed<ChatBody> {
  if (!isObj(body)) return fail("The message must be a JSON object.");
  const id = optionalId(body, "id");
  if (!id.ok) return fail('"id" must be a UUID.');
  // The chat is the whole house's; a room is only a tag on the line, and optional.
  const roomKey = body.roomKey === undefined || body.roomKey === null || body.roomKey === "" ? CHAT_HOUSE : body.roomKey;
  if (typeof roomKey !== "string" || roomKey.length > MAX_ROOM_KEY || /[\u0000-\u001f]/.test(roomKey)) return fail("That room is not valid.");
  const text = typeof body.text === "string" ? body.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim() : "";
  if (text === "") return fail("Write something first.");
  if (text.length > MAX_CHAT_TEXT) return fail(`The message is longer than ${MAX_CHAT_TEXT} characters.`);
  return { ok: true, value: { id: id.id, roomKey, text } };
}
