#!/usr/bin/env node
/**
 * Policy and route tests for the backend, run against the LOCAL Amplify stack.
 *
 *   PORT=3100 aws amplifygen3 local run --port 3101 --db-port 5433 --gui-port 54333 --mail-port 8026
 *   node e2e/policies.mjs
 *
 * Signs up two throwaway users (A and B) through the auth API, has A create a
 * house through POST /api/houses, then checks:
 *   - through the Data API (/rest/<table>), that B and a signed-out caller
 *     read nothing of A's house in any table, and A reads only A's rows;
 *   - that no client role can INSERT, UPDATE or DELETE any table directly;
 *   - through the app's routes, that B cannot save a version or add a pin to
 *     A's house, that a relative who joined by invite can add their own pin
 *     but not delete A's, and that revoking the invite shuts that relative out;
 *   - media: only allow-listed types whose first bytes match are stored
 *     (XHTML typed audio/x+xml or image/svg+xml, a JPEG typed audio/mp4 are
 *     415), and every media answer carries a sandbox CSP and nosniff;
 *   - the family chat: B and a signed-out caller can neither read nor write
 *     it, nobody can write as someone else, and a relative whose link was
 *     switched off is shut out of it;
 *   - guessing 5-digit house codes stops at a daily limit that both routes
 *     share and that a forged x-forwarded-for does not reset;
 *   - limits that must hold under concurrency (live links per house), typed
 *     name collisions on join (409), moving a relative across links, the
 *     owner removing a relative, stable error codes, and bodies over the cap
 *     without Content-Length (413).
 * Prints PASS or FAIL per check and exits non-zero on any FAIL. Deletes the
 * house and both users at the end.
 *
 * Environment: API (default http://localhost:3101), APP (default
 * http://localhost:3100), KEY (default hpk_v1.local), AUTH_ORIGIN (default
 * APP). No dependencies beyond
 * the app's own (the SDK's server admin removes the test users).
 */
import { randomBytes, randomUUID } from "node:crypto";

const API = process.env.API ?? "http://localhost:3101";
const APP = process.env.APP ?? "http://localhost:3100";
const KEY = process.env.KEY ?? "hpk_v1.local";
/** The origin the auth API trusts, when the app under test runs on another port. */
const AUTH_ORIGIN = process.env.AUTH_ORIGIN ?? APP;
const TABLES = ["houses", "invites", "members", "plan_versions", "pins", "usage", "media", "room_messages", "chat_reads"];

let failures = 0;
let passes = 0;
function check(name, ok, detail = "") {
  if (ok) {
    passes += 1;
    console.log(`PASS ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `  (${detail})` : ""}`);
  }
}

/* ---------- HTTP helpers ---------- */

function cookiesFrom(response) {
  return response.headers.getSetCookie()
    .map((line) => line.split(";")[0])
    .filter((pair) => pair.slice(pair.indexOf("=") + 1) !== "");
}

async function call(url, { method = "GET", headers = {}, body, cookies = [] } = {}) {
  const h = { ...headers };
  if (cookies.length) h.cookie = cookies.join("; ");
  let payload = body;
  if (body !== undefined && !(body instanceof FormData) && typeof body !== "string") {
    payload = JSON.stringify(body);
    h["content-type"] ??= "application/json";
  }
  const send = () => fetch(url, { method, headers: h, body: payload, redirect: "manual" });
  // The server hangs up after refusing an oversized body; a call that picks up that closed connection is sent again.
  const response = await send().catch((e) => {
    if (e?.cause?.code === "ECONNRESET" || e?.cause?.code === "UND_ERR_SOCKET") return send();
    throw e;
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, json, text, headers: response.headers, response };
}

/** A call to the app's routes, from the app's own origin. */
function app(path, opts = {}) {
  return call(`${APP}${path}`, { ...opts, headers: { origin: APP, ...(opts.headers ?? {}) } });
}

/** A Data API call as anon (key only) or as a user (key + JWT). */
function rest(path, { jwt, method = "GET", body, prefer } = {}) {
  const headers = { apikey: KEY };
  if (jwt) headers.authorization = `Bearer ${jwt}`;
  if (prefer) headers.prefer = prefer;
  return call(`${API}/rest/${path}`, { method, headers, body });
}

/* ---------- Users ---------- */

async function signUp(label) {
  const email = `hwl-e2e-${label}-${randomBytes(4).toString("hex")}@example.com`;
  const password = randomBytes(18).toString("base64url");
  const headers = { apikey: KEY, origin: AUTH_ORIGIN };
  const up = await call(`${API}/auth/sign-up/email`, { method: "POST", headers, body: { email, password, name: `Test ${label}` } });
  if (up.status >= 300) throw new Error(`sign-up ${label} failed: ${up.status} ${up.text.slice(0, 200)}`);
  const signIn = await call(`${API}/auth/sign-in/email`, { method: "POST", headers, body: { email, password } });
  if (signIn.status >= 300) throw new Error(`sign-in ${label} failed: ${signIn.status}`);
  const cookies = cookiesFrom(signIn.response);
  const token = await call(`${API}/auth/token`, { headers: { apikey: KEY }, cookies });
  if (!token.json?.token) throw new Error(`no JWT for ${label}: ${token.status}`);
  const me = await call(`${API}/auth/get-session`, { headers: { apikey: KEY }, cookies });
  return { label, email, cookies, jwt: token.json.token, id: me.json?.user?.id };
}

/* ---------- Fixtures ---------- */

const PLAN = {
  rooms: [
    { key: "hall-aaaa", name: "Hall", kind: "hall", x: 0, y: 0, w: 4, h: 4 },
    { key: "kitchen-bbbb", name: "Kitchen", kind: "kitchen", x: 4, y: 0, w: 4, h: 4 },
  ],
  openings: [
    { id: "entrance", type: "entrance", a: "hall-aaaa", b: null, wall: "s", offset: 0.5 },
    { id: "door-1", type: "door", a: "hall-aaaa", b: "kitchen-bbbb", wall: "e", offset: 0.5 },
  ],
};
const textPin = (text, extra = {}) => ({ roomKey: "hall-aaaa", u: 0.4, v: 0.6, kind: "text", text, consent: false, ...extra });

/** True when a Data API read returned no rows or was refused outright. */
const readsNothing = (r) => (r.status === 200 && Array.isArray(r.json) && r.json.length === 0) || r.status === 401 || r.status === 403;
/** True when a write was refused (no grant, or no policy). */
const refused = (r) => r.status === 401 || r.status === 403 || r.status === 404 || r.status === 405 || r.status === 409
  || (r.status === 200 && Array.isArray(r.json) && r.json.length === 0);

/* ---------- Run ---------- */

/** Every answer from /api/media, for the header check. */
const mediaAnswers = [];

async function main() {
  const health = await app("/api/health");
  check("GET /api/health answers 200 {ok:true}", health.status === 200 && health.json?.ok === true, `${health.status}`);
  check("/api/health reports db:true and the media store", health.json?.db === true && ["s3", "table"].includes(health.json?.media), health.text.slice(0, 120));

  const A = await signUp("a");
  const B = await signUp("b");
  check("two users signed up and got JWTs", Boolean(A.jwt && B.jwt && A.id && B.id));

  // A creates a house through the route.
  const created = await app("/api/houses", {
    method: "POST", cookies: A.cookies,
    body: { title: "E2E house", locale: "en", ownerName: "Alice", plan: PLAN, source: "wizard" },
  });
  check("A creates a house through POST /api/houses (201)", created.status === 201, `${created.status} ${created.text.slice(0, 120)}`);
  const houseId = created.json?.house?.id;
  const ownerMemberId = created.json?.memberId;
  if (!houseId) throw new Error("no house; cannot go on");

  const again = await app("/api/houses", {
    method: "POST", cookies: A.cookies,
    body: { id: houseId, title: "E2E house", locale: "en", ownerName: "Alice", plan: PLAN, source: "wizard" },
  });
  check("creating the same house id again is idempotent (200)", again.status === 200 && again.json?.house?.id === houseId, `${again.status}`);
  const stolen = await app("/api/houses", {
    method: "POST", cookies: B.cookies,
    body: { id: houseId, title: "Mine now", locale: "en", ownerName: "Bob", plan: PLAN, source: "wizard" },
  });
  check("B cannot take over A's house id (409)", stolen.status === 409, `${stolen.status}`);

  // An invite and a pin by A, so every table has a row of A's house.
  const invite = await app("/api/invites", { method: "POST", cookies: A.cookies, body: { houseId } });
  check("A creates an invite link (201, token returned once)", invite.status === 201 && typeof invite.json?.token === "string", `${invite.status}`);
  const token = invite.json?.token;
  const inviteId = invite.json?.invite?.id;
  const aPin = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: A.cookies, body: textPin("A's memory") });
  check("A adds a pin (201)", aPin.status === 201, `${aPin.status} ${aPin.text.slice(0, 120)}`);
  const aPinId = aPin.json?.pin?.id;

  // A line in the family chat, and a "seen" mark, so those tables have a row too.
  const chat = `/api/houses/${houseId}/chat`;
  const aLine = await app(chat, { method: "POST", cookies: A.cookies, body: { text: "A's chat line" } });
  check("A writes in the family chat (201)", aLine.status === 201 && aLine.json?.message?.memberId === ownerMemberId, `${aLine.status} ${aLine.text.slice(0, 120)}`);
  const aSeen = await app(`${chat}/seen`, { method: "POST", cookies: A.cookies, body: {} });
  check("A marks the chat as seen (200)", aSeen.status === 200, `${aSeen.status}`);

  /* --- Data API reads --- */
  for (const table of TABLES) {
    const anon = await rest(`${table}?select=*`);
    check(`anon reads nothing from ${table}`, readsNothing(anon), `${anon.status} ${anon.text.slice(0, 80)}`);
    const columns = table === "invites" ? "id,house_id" : table === "members" ? "id,house_id" : table === "houses" ? "id" : table === "usage" ? "subject" : table === "chat_reads" ? "house_id" : "id";
    const b = await rest(`${table}?select=${columns}`, { jwt: B.jwt });
    check(`B reads nothing from ${table}`, readsNothing(b), `${b.status} ${b.text.slice(0, 80)}`);
  }

  const aHouses = await rest("houses?select=id,owner_id", { jwt: A.jwt });
  check("A reads exactly A's house from houses", aHouses.status === 200 && aHouses.json.length === 1 && aHouses.json[0].id === houseId, aHouses.text.slice(0, 120));
  for (const table of ["members", "plan_versions", "pins", "invites"]) {
    const r = await rest(`${table}?select=id,house_id`, { jwt: A.jwt });
    const rows = Array.isArray(r.json) ? r.json : [];
    check(`A reads only rows of A's house from ${table} (${rows.length})`, r.status === 200 && rows.length > 0 && rows.every((x) => x.house_id === houseId), r.text.slice(0, 120));
  }
  const hashes = await rest("invites?select=token_hash", { jwt: A.jwt });
  check("A cannot read invite token hashes (column not granted)", hashes.status === 401 || hashes.status === 403, `${hashes.status}`);
  const secrets = await rest("members?select=guest_secret_hash", { jwt: A.jwt });
  check("A cannot read guest secret hashes (column not granted)", secrets.status === 401 || secrets.status === 403, `${secrets.status}`);
  for (const table of ["usage", "media", "room_messages", "chat_reads"]) {
    const r = await rest(`${table}?select=*`, { jwt: A.jwt });
    check(`A reads nothing from ${table} (server only)`, readsNothing(r), `${r.status}`);
  }

  /* --- Data API writes: none for any client role --- */
  const rows = {
    houses: { owner_id: A.id, title: "Direct", locale: "en" },
    invites: { house_id: houseId, token_hash: "0".repeat(64) },
    members: { house_id: houseId, display_name: "Direct", role: "contributor" },
    plan_versions: { house_id: houseId, member_id: ownerMemberId, source: "manual", plan: PLAN },
    pins: { house_id: houseId, member_id: ownerMemberId, room_key: "hall-aaaa", u: 0.1, v: 0.1, kind: "text", body: "direct" },
    usage: { subject: "direct", kind: "join", count: 0 },
    media: { house_id: houseId, key: "x", part: 0, type: "image/png", bytes: 1, data: "\\x00" },
    room_messages: { house_id: houseId, member_id: ownerMemberId, room_key: "house", body: "direct" },
    chat_reads: { house_id: houseId, member_id: ownerMemberId },
  };
  const filters = {
    houses: `id=eq.${houseId}`, invites: `house_id=eq.${houseId}`, members: `house_id=eq.${houseId}`,
    plan_versions: `house_id=eq.${houseId}`, pins: `house_id=eq.${houseId}`, usage: "subject=neq.__none__",
    media: `house_id=eq.${houseId}`, room_messages: `house_id=eq.${houseId}`, chat_reads: `house_id=eq.${houseId}`,
  };
  const patches = {
    houses: { title: "Hacked" }, invites: { revoked_at: null }, members: { display_name: "Hacked" },
    plan_versions: { source: "manual" }, pins: { body: "Hacked" }, usage: { count: 0 }, media: { type: "text/html" },
    room_messages: { body: "Hacked" }, chat_reads: { last_read_at: "2020-01-01T00:00:00Z" },
  };
  for (const [who, jwt] of [["anon", undefined], ["A", A.jwt], ["B", B.jwt]]) {
    for (const table of TABLES) {
      const ins = await rest(table, { jwt, method: "POST", body: rows[table], prefer: "return=representation" });
      check(`${who} cannot INSERT into ${table}`, refused(ins) && ins.status !== 200, `${ins.status} ${ins.text.slice(0, 80)}`);
      const upd = await rest(`${table}?${filters[table]}`, { jwt, method: "PATCH", body: patches[table], prefer: "return=representation" });
      check(`${who} cannot UPDATE ${table}`, refused(upd), `${upd.status} ${upd.text.slice(0, 80)}`);
      const del = await rest(`${table}?${filters[table]}`, { jwt, method: "DELETE", prefer: "return=representation" });
      check(`${who} cannot DELETE from ${table}`, refused(del), `${del.status} ${del.text.slice(0, 80)}`);
    }
    const rpc = await rest("rpc/bump_usage", { jwt, method: "POST", body: { p_subject: "x", p_kind: "join", p_limit: 5 } });
    check(`${who} cannot call rpc/bump_usage`, rpc.status >= 400, `${rpc.status}`);
    const rpc2 = await rest("rpc/take_invite_join", { jwt, method: "POST", body: { p_invite: inviteId } });
    check(`${who} cannot call rpc/take_invite_join`, rpc2.status >= 400, `${rpc2.status}`);
    const newRpcs = {
      create_house: { p_id: randomUUID(), p_owner: A.id, p_title: "x", p_locale: "en", p_created_at: new Date().toISOString(), p_max_houses: 99 },
      create_invite_with_code: { p_house: houseId, p_token_hash: "3".repeat(64), p_party_code: "12345", p_max_live: 99 },
      create_invite: { p_house: houseId, p_token_hash: "1".repeat(64), p_max_live: 99 },
      join_new_member: { p_invite: inviteId, p_member: randomUUID(), p_name: "Direct", p_secret_hash: "2".repeat(64) },
      reserve_house_media: { p_house: houseId, p_bytes: 1, p_limit: 999999999 },
      release_house_media: { p_house: houseId, p_bytes: 1 },
    };
    for (const [fn, args] of Object.entries(newRpcs)) {
      const r = await rest(`rpc/${fn}`, { jwt, method: "POST", body: args });
      check(`${who} cannot call rpc/${fn}`, r.status >= 400, `${r.status}`);
    }
    const priv = await rest("rpc/my_house_ids", { jwt, method: "POST", body: {} });
    check(`${who} cannot reach private.my_house_ids over /rest`, priv.status >= 400, `${priv.status}`);
  }
  const still = await rest(`houses?select=title&id=eq.${houseId}`, { jwt: A.jwt });
  check("A's house is unchanged after the direct write attempts", still.json?.[0]?.title === "E2E house", still.text.slice(0, 80));
  const stillPins = await rest(`pins?select=body&house_id=eq.${houseId}`, { jwt: A.jwt });
  check("A's pin is unchanged after the direct write attempts", stillPins.json?.length === 1 && stillPins.json[0].body === "A's memory", stillPins.text.slice(0, 80));

  /* --- Routes as B and signed out --- */
  const bRead = await app(`/api/houses/${houseId}`, { cookies: B.cookies });
  check("B cannot read A's house through the route (403)", bRead.status === 403, `${bRead.status}`);
  check("a refusal carries a stable code (forbidden) next to the English error", bRead.json?.code === "forbidden" && typeof bRead.json?.error === "string", bRead.text.slice(0, 120));
  const anonRead = await app(`/api/houses/${houseId}`);
  check("a signed-out caller cannot read A's house (401)", anonRead.status === 401, `${anonRead.status}`);
  check("a signed-out refusal carries code signed_out", anonRead.json?.code === "signed_out", anonRead.text.slice(0, 120));
  const bVersion = await app(`/api/houses/${houseId}/version`, { method: "PUT", cookies: B.cookies, body: { plan: PLAN, source: "manual" } });
  check("B cannot PUT a version to A's house (403)", bVersion.status === 403, `${bVersion.status}`);
  const bPin = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: B.cookies, body: textPin("B was here") });
  check("B cannot add a pin to A's house (403)", bPin.status === 403, `${bPin.status}`);
  const bInvite = await app("/api/invites", { method: "POST", cookies: B.cookies, body: { houseId } });
  check("B cannot create an invite for A's house (403)", bInvite.status === 403, `${bInvite.status}`);
  const bRename = await app(`/api/houses/${houseId}`, { method: "PATCH", cookies: B.cookies, body: { title: "B's" } });
  check("B cannot rename A's house (403)", bRename.status === 403, `${bRename.status}`);
  const bDelete = await app(`/api/houses/${houseId}`, { method: "DELETE", cookies: B.cookies });
  check("B cannot delete A's house (403)", bDelete.status === 403, `${bDelete.status}`);
  const bList = await app("/api/houses", { cookies: B.cookies });
  check("B's house list is empty", bList.status === 200 && Array.isArray(bList.json?.houses) && bList.json.houses.length === 0, bList.text.slice(0, 80));
  const aList = await app("/api/houses", { cookies: A.cookies });
  check("A's house list has the house", aList.status === 200 && aList.json?.houses?.some((h) => h.id === houseId), aList.text.slice(0, 80));
  for (const [who, cookies, status] of [["B", B.cookies, 403], ["a signed-out caller", [], 401]]) {
    const read = await app(chat, { cookies });
    check(`${who} cannot read the family chat (${status})`, read.status === status && !read.text.includes("A's chat line"), `${read.status}`);
    const write = await app(chat, { method: "POST", cookies, body: { text: "let me in" } });
    check(`${who} cannot write in the family chat (${status})`, write.status === status, `${write.status}`);
    const seen = await app(`${chat}/seen`, { cookies });
    check(`${who} cannot see who has read the chat (${status})`, seen.status === status, `${seen.status}`);
    const mark = await app(`${chat}/seen`, { method: "POST", cookies, body: {} });
    check(`${who} cannot mark the chat as seen (${status})`, mark.status === status, `${mark.status}`);
  }
  const noOriginChat = await call(`${APP}${chat}`, { method: "POST", cookies: A.cookies, body: { text: "no origin" } });
  check("a chat line without Origin is refused (403)", noOriginChat.status === 403, `${noOriginChat.status}`);
  const noOrigin = await call(`${APP}/api/houses/${houseId}/pins`, { method: "POST", cookies: A.cookies, body: textPin("no origin") });
  check("a state-changing request without Origin is refused (403)", noOrigin.status === 403, `${noOrigin.status}`);
  const badOrigin = await call(`${APP}/api/houses/${houseId}/pins`, { method: "POST", cookies: A.cookies, headers: { origin: "https://evil.example" }, body: textPin("evil") });
  check("a state-changing request from another origin is refused (403)", badOrigin.status === 403, `${badOrigin.status}`);
  const huge = new TextEncoder().encode(JSON.stringify({ title: "x".repeat(300 * 1024) }));
  const streamed = await fetch(`${APP}/api/houses/${houseId}`, {
    method: "PATCH",
    headers: { origin: APP, cookie: A.cookies.join("; "), "content-type": "application/json" },
    body: new ReadableStream({ start(c) { c.enqueue(huge); c.close(); } }),
    duplex: "half",
  });
  check("a JSON body over the cap sent without Content-Length is refused (413)", streamed.status === 413, `${streamed.status}`);
  const oldPin = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: A.cookies, body: textPin("An old memory", { createdAt: "2020-01-02T03:04:05Z" }) });
  check("a moved pin keeps its past createdAt", oldPin.status === 201 && String(oldPin.json?.pin?.createdAt).startsWith("2020-01-02T03:04:05"), `${oldPin.status} ${oldPin.json?.pin?.createdAt}`);
  const futurePin = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: A.cookies, body: textPin("From the future", { createdAt: "2999-01-01T00:00:00Z" }) });
  check("a createdAt in the future is ignored (now is used)", futurePin.status === 201 && !String(futurePin.json?.pin?.createdAt).startsWith("2999"), `${futurePin.status} ${futurePin.json?.pin?.createdAt}`);
  const missingPin = await app(`/api/houses/${houseId}/pins/${randomUUID()}`, { method: "DELETE", cookies: A.cookies });
  check("deleting a pin that is not in the house is 404 (not 403)", missingPin.status === 404 && missingPin.json?.code === "not_found", `${missingPin.status}`);

  /* --- A relative joins by invite --- */
  const join = await app("/api/join", { method: "POST", body: { token, name: "Karim" } });
  const guestCookies = cookiesFrom(join.response).filter((c) => c.startsWith(`hwl_g_${houseId}=`));
  const setCookie = join.response.headers.getSetCookie().join("\n");
  check("a relative joins by invite (200) and gets the guest cookie", join.status === 200 && guestCookies.length === 1, `${join.status} ${join.text.slice(0, 120)}`);
  check("the guest cookie is HttpOnly and SameSite=Lax", /HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie));
  const guestMemberId = join.json?.memberId;
  const typedAgain = await app("/api/join", { method: "POST", body: { token, name: "karim" } });
  check("typing a name a relative already uses is refused (409 name_taken), not a takeover", typedAgain.status === 409 && typedAgain.json?.code === "name_taken" && typedAgain.response.headers.getSetCookie().length === 0, `${typedAgain.status} ${typedAgain.text.slice(0, 120)}`);
  const stillIn = await app(`/api/houses/${houseId}`, { cookies: guestCookies });
  check("after the refused typed name, the relative's own cookie still works", stillIn.status === 200, `${stillIn.status}`);
  const gRead = await app(`/api/houses/${houseId}`, { cookies: guestCookies });
  check("the guest reads the house (200)", gRead.status === 200 && gRead.json?.memberId === guestMemberId, `${gRead.status}`);
  const gVersion = await app(`/api/houses/${houseId}/version`, { method: "PUT", cookies: guestCookies, body: { plan: PLAN, source: "manual" } });
  check("the guest saves their own version (200)", gVersion.status === 200 && gVersion.json?.version?.memberId === guestMemberId, `${gVersion.status} ${gVersion.text.slice(0, 120)}`);
  const gPin = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: guestCookies, body: textPin("Karim's memory") });
  check("the guest adds their own pin (201)", gPin.status === 201 && gPin.json?.pin?.memberId === guestMemberId, `${gPin.status} ${gPin.text.slice(0, 120)}`);
  const gPinId = gPin.json?.pin?.id;
  const gAsOwner = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: guestCookies, body: textPin("pretending", { memberId: ownerMemberId }) });
  check("the guest cannot add a pin as A (403)", gAsOwner.status === 403, `${gAsOwner.status}`);
  const gDeleteA = await app(`/api/houses/${houseId}/pins/${aPinId}`, { method: "DELETE", cookies: guestCookies });
  check("the guest cannot delete A's pin (403)", gDeleteA.status === 403, `${gDeleteA.status}`);
  const gInvite = await app("/api/invites", { method: "POST", cookies: guestCookies, body: { houseId } });
  check("the guest cannot create invites (403)", gInvite.status === 403, `${gInvite.status}`);
  const gRename = await app(`/api/houses/${houseId}`, { method: "PATCH", cookies: guestCookies, body: { title: "Karim's" } });
  check("the guest cannot rename the house (403)", gRename.status === 403, `${gRename.status}`);
  const gChat = await app(chat, { cookies: guestCookies });
  check("the guest reads the family chat (200)", gChat.status === 200 && gChat.json?.messages?.some((m) => m.text === "A's chat line"), `${gChat.status} ${gChat.text.slice(0, 120)}`);
  const gLine = await app(chat, { method: "POST", cookies: guestCookies, body: { text: "Karim here", memberId: ownerMemberId } });
  check("the guest's chat line is always their own, whatever name is sent", gLine.status === 201 && gLine.json?.message?.memberId === guestMemberId, `${gLine.status} ${gLine.text.slice(0, 120)}`);
  const gReuse = await app(chat, { method: "POST", cookies: guestCookies, body: { id: aLine.json?.message?.id, text: "Changed" } });
  check("the guest cannot reuse the id of A's chat line (409)", gReuse.status === 409, `${gReuse.status}`);
  const forged = guestCookies.map((c) => c.replace(/\.[A-Za-z0-9_-]{22}$/, `.${"A".repeat(22)}`));
  const gForged = await app(`/api/houses/${houseId}`, { cookies: forged });
  check("a guest cookie with a wrong secret gives nothing (401)", gForged.status === 401, `${gForged.status}`);

  // A voice note with a file, then playback with Range.
  const audio = new Uint8Array(5000).map((_, i) => i % 251);
  // An MP4 (M4A) file starts with a box whose type, at offset 4, is "ftyp"; the server checks it.
  audio.set([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
  const form = new FormData();
  form.set("pin", JSON.stringify({ roomKey: "kitchen-bbbb", u: 0.5, v: 0.5, kind: "voice", text: "Teta singing", consent: true, durationSec: 3 }));
  form.set("file", new Blob([audio], { type: "audio/mp4" }), "voice.m4a");
  const gVoice = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: guestCookies, body: form });
  check("the guest uploads a voice note (201)", gVoice.status === 201 && typeof gVoice.json?.pin?.mediaKey === "string", `${gVoice.status} ${gVoice.text.slice(0, 120)}`);
  const mediaKey = gVoice.json?.pin?.mediaKey;
  if (mediaKey) {
    const ranged = await call(`${APP}/api/media/${mediaKey}`, { cookies: A.cookies, headers: { range: "bytes=100-199" } });
    check("A plays the voice note with Range (206, Content-Range)", ranged.status === 206 && ranged.headers.get("content-range") === "bytes 100-199/5000", `${ranged.status} ${ranged.headers.get("content-range")}`);
    check("media is sent with private cache headers", /private/.test(ranged.headers.get("cache-control") ?? ""));
    check("media is revalidated on every use (private, no-cache)", ranged.headers.get("cache-control") === "private, no-cache", ranged.headers.get("cache-control") ?? "");
    check("an allow-listed type is served inline with its own type", ranged.headers.get("content-disposition") === "inline" && ranged.headers.get("content-type") === "audio/mp4", `${ranged.headers.get("content-disposition")} ${ranged.headers.get("content-type")}`);
    const beyond = await call(`${APP}/api/media/${mediaKey}`, { cookies: A.cookies, headers: { range: "bytes=9000-9100" } });
    check("a range past the end is 416 with Content-Range bytes */<size>", beyond.status === 416 && beyond.headers.get("content-range") === "bytes */5000", `${beyond.status} ${beyond.headers.get("content-range")}`);
    mediaAnswers.push(ranged, beyond);
    const whole = await fetch(`${APP}/api/media/${mediaKey}`, { headers: { cookie: guestCookies.join("; ") } });
    const bytes = new Uint8Array(await whole.arrayBuffer());
    check("the guest reads the whole file back unchanged (200)", whole.status === 200 && bytes.length === 5000 && bytes.every((b, i) => b === audio[i]), `${whole.status} ${bytes.length}`);
    mediaAnswers.push({ status: whole.status, headers: whole.headers });
    const bMedia = await call(`${APP}/api/media/${mediaKey}`, { cookies: B.cookies });
    check("B cannot fetch the house's media (403)", bMedia.status === 403, `${bMedia.status}`);
    const anonMedia = await call(`${APP}/api/media/${mediaKey}`);
    check("a signed-out caller cannot fetch the house's media (401)", anonMedia.status === 401, `${anonMedia.status}`);
    const noFile = await call(`${APP}/api/media/${houseId}/${randomUUID()}`, { cookies: A.cookies });
    check("a media key with no pin in the house is 404", noFile.status === 404, `${noFile.status}`);
    mediaAnswers.push(bMedia, anonMedia, noFile);
  }

  /* --- Uploads: exact types, and contents that match them --- */
  const xhtml = '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body><script>alert(document.domain)</script></body></html>';
  const jpeg = new Uint8Array(64);
  jpeg.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const upload = (who, kind, blob) => {
    const f = new FormData();
    f.set("pin", JSON.stringify({ roomKey: "hall-aaaa", u: 0.5, v: 0.5, kind, text: "", consent: kind === "voice" }));
    f.set("file", blob, "file");
    return app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: who, body: f });
  };
  for (const [who, cookies] of [["the owner", A.cookies], ["the guest", guestCookies]]) {
    const xmlAudio = await upload(cookies, "voice", new Blob([xhtml], { type: "audio/x+xml" }));
    check(`${who}'s XHTML typed audio/x+xml is refused (415)`, xmlAudio.status === 415 && xmlAudio.json?.code === "bad_type", `${xmlAudio.status} ${xmlAudio.text.slice(0, 120)}`);
    const svg = await upload(cookies, "photo", new Blob([xhtml], { type: "image/svg+xml" }));
    check(`${who}'s image/svg+xml is refused (415)`, svg.status === 415, `${svg.status} ${svg.text.slice(0, 120)}`);
    const lying = await upload(cookies, "voice", new Blob([jpeg], { type: "audio/mp4" }));
    check(`${who}'s JPEG body typed audio/mp4 is refused (415, contents do not match)`, lying.status === 415, `${lying.status} ${lying.text.slice(0, 120)}`);
  }
  const realJpeg = await upload(A.cookies, "photo", new Blob([jpeg], { type: "image/jpeg" }));
  check("a real JPEG typed image/jpeg is kept (201)", realJpeg.status === 201, `${realJpeg.status} ${realJpeg.text.slice(0, 120)}`);
  if (realJpeg.json?.pin?.mediaKey) {
    const shown = await call(`${APP}/api/media/${realJpeg.json.pin.mediaKey}`, { cookies: A.cookies });
    mediaAnswers.push(shown);
  }
  check(
    `every media answer (${mediaAnswers.length}: 200, 206, 401, 403, 404, 416) carries CSP "default-src 'none'; sandbox" and nosniff`,
    mediaAnswers.length >= 6 && mediaAnswers.every((r) => r.headers.get("content-security-policy") === "default-src 'none'; sandbox" && r.headers.get("x-content-type-options") === "nosniff"),
    mediaAnswers.map((r) => `${r.status}:${r.headers.get("content-security-policy")}/${r.headers.get("x-content-type-options")}`).join(" "),
  );
  const noConsent = new FormData();
  noConsent.set("pin", JSON.stringify({ roomKey: "kitchen-bbbb", u: 0.5, v: 0.5, kind: "voice", text: "", consent: false }));
  noConsent.set("file", new Blob([audio], { type: "audio/mp4" }));
  const gNoConsent = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: guestCookies, body: noConsent });
  check("a voice note without consent is refused (400)", gNoConsent.status === 400, `${gNoConsent.status}`);

  const aDeletesGuestPin = await app(`/api/houses/${houseId}/pins/${gPinId}`, { method: "DELETE", cookies: A.cookies });
  check("the owner may delete the guest's pin (200)", aDeletesGuestPin.status === 200, `${aDeletesGuestPin.status}`);

  // Rejoin by picking the same name replaces the secret.
  const rejoin = await app("/api/join", { method: "POST", body: { token, memberId: guestMemberId } });
  const newGuestCookies = cookiesFrom(rejoin.response).filter((c) => c.startsWith(`hwl_g_${houseId}=`));
  check("picking an existing name rejoins as the same member", rejoin.status === 200 && rejoin.json?.memberId === guestMemberId, `${rejoin.status}`);
  const oldCookie = await app(`/api/houses/${houseId}`, { cookies: guestCookies });
  check("the replaced guest cookie no longer works (401)", oldCookie.status === 401, `${oldCookie.status}`);

  /* --- Revoke --- */
  const list = await app(`/api/invites?house=${houseId}`, { cookies: A.cookies });
  check("A lists invites without tokens", list.status === 200 && list.json?.invites?.length >= 1 && !JSON.stringify(list.json).includes(token), `${list.status}`);
  const revoke = await app(`/api/invites/${inviteId}`, { method: "DELETE", cookies: A.cookies });
  check("A revokes the invite (200)", revoke.status === 200 && revoke.json?.invite?.state === "revoked", `${revoke.status}`);
  const gAfter = await app(`/api/houses/${houseId}`, { cookies: newGuestCookies });
  check("after revoking, the guest cannot read the house (403)", gAfter.status === 403, `${gAfter.status}`);
  const gPinAfter = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: newGuestCookies, body: textPin("after revoke") });
  check("after revoking, the guest cannot add a pin (403)", gPinAfter.status === 403, `${gPinAfter.status}`);
  const gChatAfter = await app(chat, { cookies: newGuestCookies });
  check("after revoking, the guest cannot read the family chat (403)", gChatAfter.status === 403, `${gChatAfter.status}`);
  const gLineAfter = await app(chat, { method: "POST", cookies: newGuestCookies, body: { text: "still here?" } });
  check("after revoking, the guest cannot write in the family chat (403)", gLineAfter.status === 403, `${gLineAfter.status}`);
  const joinAfter = await app("/api/join", { method: "POST", body: { token, name: "Someone" } });
  check("the revoked link refuses new joins (410 revoked)", joinAfter.status === 410 && joinAfter.json?.state === "revoked", `${joinAfter.status}`);
  check("the revoked link's refusal carries code link_revoked", joinAfter.json?.code === "link_revoked", joinAfter.text.slice(0, 120));

  /* --- The join cap: 12 new people per link --- */
  const capped = await app("/api/invites", { method: "POST", cookies: A.cookies, body: { houseId } });
  const capToken = capped.json?.token;

  // A relative of the switched-off link is listed on the new one and moves to it (not counted as new).
  const moved = await app("/api/join", { method: "POST", body: { token: capToken, memberId: guestMemberId } });
  const movedCookies = cookiesFrom(moved.response).filter((c) => c.startsWith(`hwl_g_${houseId}=`));
  check("a relative of an old link picks their name on a new link and is moved to it (200)", moved.status === 200 && moved.json?.memberId === guestMemberId, `${moved.status} ${moved.text.slice(0, 120)}`);
  const movedRead = await app(`/api/houses/${houseId}`, { cookies: movedCookies });
  check("after moving to the live link, that relative reads the house again (200)", movedRead.status === 200, `${movedRead.status}`);
  let joined = 0;
  for (let i = 0; i < 12; i += 1) {
    const r = await app("/api/join", { method: "POST", body: { token: capToken, name: `Cousin ${i + 1}` } });
    if (r.status === 200) joined += 1;
  }
  const thirteenth = await app("/api/join", { method: "POST", body: { token: capToken, name: "Cousin 13" } });
  check("a link lets 12 new people in, then refuses the 13th (410 full)", joined === 12 && thirteenth.status === 410 && thirteenth.json?.state === "full", `${joined} ${thirteenth.status}`);
  const cousins = (await app(`/api/houses/${houseId}`, { cookies: A.cookies })).json?.house?.members ?? [];
  const cousin3 = cousins.find((m) => m.displayName === "Cousin 3")?.id;
  const returning = await app("/api/join", { method: "POST", body: { token: capToken, memberId: cousin3 } });
  check("a full link still lets a returning name back in", returning.status === 200, `${returning.status}`);
  const typedFull = await app("/api/join", { method: "POST", body: { token: capToken, name: "COUSIN 3" } });
  check("on a full link, typing a name already there is 409 (choose it from the list)", typedFull.status === 409, `${typedFull.status}`);

  /* --- The owner removes a relative --- */
  const cousinCookies = cookiesFrom(returning.response).filter((c) => c.startsWith(`hwl_g_${houseId}=`));
  const cousin4 = cousins.find((m) => m.displayName === "Cousin 4")?.id;
  const guestRemoves = await app(`/api/houses/${houseId}/members/${cousin4}`, { method: "DELETE", cookies: cousinCookies });
  check("a guest cannot remove a relative (403)", guestRemoves.status === 403, `${guestRemoves.status}`);
  const removeSelf = await app(`/api/houses/${houseId}/members/${ownerMemberId}`, { method: "DELETE", cookies: A.cookies });
  check("the owner cannot remove themselves (400)", removeSelf.status === 400, `${removeSelf.status}`);
  const cousinPin = await app(`/api/houses/${houseId}/pins`, { method: "POST", cookies: cousinCookies, body: textPin("Cousin 3 was here") });
  const removeCousin = await app(`/api/houses/${houseId}/members/${cousin3}`, { method: "DELETE", cookies: A.cookies });
  check("the owner removes a relative (200)", removeCousin.status === 200 && cousinPin.status === 201, `${removeCousin.status} ${cousinPin.status}`);
  const removedRead = await app(`/api/houses/${houseId}`, { cookies: cousinCookies });
  check("after removal, the relative's cookie gets 403 (code removed)", removedRead.status === 403 && removedRead.json?.code === "removed", `${removedRead.status} ${removedRead.text.slice(0, 120)}`);
  const afterRemoval = (await app(`/api/houses/${houseId}`, { cookies: A.cookies })).json?.house;
  check("the removed relative's memories went with them", Boolean(afterRemoval) && !afterRemoval.pins.some((p) => p.memberId === cousin3) && !afterRemoval.members.some((m) => m.id === cousin3), "");
  check("versions come back owner first", afterRemoval?.versions?.[0]?.memberId === ownerMemberId, afterRemoval?.versions?.[0]?.memberId ?? "");

  /* --- Live links per house hold under concurrency --- */
  const liveNow = async () => ((await app(`/api/invites?house=${houseId}`, { cookies: A.cookies })).json?.invites ?? [])
    .filter((i) => i.state === "live").length;
  let live = await liveNow();
  while (live < 8) {
    const r = await app("/api/invites", { method: "POST", cookies: A.cookies, body: { houseId } });
    if (r.status !== 201) break;
    live += 1;
  }
  const burst = await Promise.all(Array.from({ length: 5 }, () => app("/api/invites", { method: "POST", cookies: A.cookies, body: { houseId } })));
  const madeInBurst = burst.filter((r) => r.status === 201).length;
  const liveAfter = await liveNow();
  check(
    "five links made at once when 8 are live: 2 made, 3 refused (429), never more than 10 live",
    live === 8 && madeInBurst === 2 && burst.filter((r) => r.status === 429).length === 3 && liveAfter === 10,
    `before ${live}, made ${madeInBurst}, statuses ${burst.map((r) => r.status).join(",")}, after ${liveAfter}`,
  );

  /* --- What a right 5-digit code opens --- */
  const code = burst.find((r) => r.status === 201)?.json?.partyCode;
  const byCode = await app("/api/join/code", { method: "POST", body: { code } });
  check("a right code shows the house's name, not its relatives", byCode.status === 200 && byCode.json?.houseTitle && byCode.json.members === undefined, `${byCode.status}`);
  const takeOver = await app("/api/join", { method: "POST", body: { partyCode: code, memberId: guestMemberId } });
  check("a right code cannot take a relative's place (403)", takeOver.status === 403 && !takeOver.headers?.get?.("set-cookie"), `${takeOver.status}`);
  const newByCode = await app("/api/join", { method: "POST", body: { partyCode: code, name: "Neighbour" } });
  check("a right code lets someone new in (200)", newByCode.status === 200, `${newByCode.status} ${newByCode.text.slice(0, 120)}`);

  /* --- Guessing 5-digit house codes (last: it uses up the day's tries) --- */
  // Real guesses, each claiming to come from another address.
  const digits = (i) => String(i).padStart(5, "0");
  const guess = (path, i) => app(path, {
    method: "POST", headers: { "x-forwarded-for": `203.0.113.${i % 250}, 198.51.100.${i % 250}` },
    // A member id that does not exist: even a lucky guess joins nobody.
    body: path === "/api/join" ? { partyCode: digits(i), memberId: randomUUID() } : { code: digits(i) },
  });
  let allowed = 0;
  for (let i = 0; i < 400; i += 20) {
    const tries = await Promise.all(Array.from({ length: 20 }, (_, k) => guess(k % 2 ? "/api/join" : "/api/join/code", i + k)));
    allowed += tries.filter((r) => r.status !== 429).length;
  }
  const [spentJoin, spentLookup] = [await guess("/api/join", 1), await guess("/api/join/code", 1)];
  check("guessing house codes stops at 300 a day, from any address", allowed > 0 && allowed <= 300 && spentJoin.status === 429, `${allowed} of 400 went through, then ${spentJoin.status}`);
  check("both routes share the limit (429)", spentLookup.status === 429 && spentLookup.json?.code === "rate_limited", `${spentLookup.status}`);
  const linkInvite = await app("/api/join", { method: "POST", body: { token: capToken, name: "Cousin 14" } });
  check("invite links still answer when the code limit is spent", linkInvite.status === 410 && linkInvite.json?.state === "full", `${linkInvite.status}`);

  /* --- Clean up --- */
  const del = await app(`/api/houses/${houseId}`, { method: "DELETE", cookies: A.cookies });
  check("A deletes the house (200)", del.status === 200, `${del.status}`);
  const gone = await rest(`houses?select=id&id=eq.${houseId}`, { jwt: A.jwt });
  check("the house is gone", gone.status === 200 && gone.json.length === 0);

  try {
    const { createServerAdmin } = await import("@aws-amplifygen3/auth-js/server");
    const adminAuth = createServerAdmin({ baseUrl: `${API}/auth` });
    for (const user of [A, B]) {
      const { error } = await adminAuth.deleteUser({ userId: user.id });
      if (error) console.log(`note: could not delete test user ${user.email}: ${error.code ?? error.message}`);
      else console.log(`deleted test user ${user.email}`);
    }
  } catch (e) {
    console.log(`note: test users left behind (${e instanceof Error ? e.message : e})`);
  }
}

main()
  .catch((e) => {
    failures += 1;
    console.log(`FAIL the run stopped: ${e instanceof Error ? e.message : e}`);
  })
  .finally(() => {
    console.log(`\n${passes} passed, ${failures} failed`);
    process.exit(failures === 0 ? 0 : 1);
  });
