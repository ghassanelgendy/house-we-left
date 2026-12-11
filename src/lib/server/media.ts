import "server-only";
import { randomUUID } from "node:crypto";
import {
  DeleteObjectsCommand, GetObjectCommand, HeadBucketCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { MAX_MEDIA_BYTES } from "../store/types.ts";
import type { Admin } from "./admin.ts";
import { BACKEND_TIMEOUT_MS, runtimeEnv } from "./env.ts";
import { backendError } from "./houses.ts";
import { parseRange } from "./validate.ts";
import type { ByteRange } from "./validate.ts";

/**
 * Photo and voice bytes. With BUCKET_NAME and BUCKET_REGION set (the s3
 * integration, or set by hand locally) objects go to S3 under
 * `media/<houseId>/<uuid>`. Without a bucket they go to the `media` table,
 * in parts small enough for the Data API's 1 MiB signed-request cap. Each pin
 * records where its file went (`pins.media_store`), and reads and deletes go
 * to that store, so switching storage later never strands earlier files.
 *
 * The 200 MB per house is a counter on the house (`houses.media_bytes`),
 * raised in one statement before a file is stored and lowered only after a
 * file is deleted. A file left behind by a failed request therefore still
 * counts, so leftovers can never push a house past the cap.
 */

export type MediaStore = "s3" | "table";

export const MAX_HOUSE_MEDIA_BYTES = 200 * 1024 * 1024;
/** Raw bytes per database part: hex-encoded, a part stays well under 1 MiB of JSON. */
const PART_BYTES = 384 * 1024;

export { MAX_MEDIA_BYTES };

let s3: S3Client | null = null;
let s3Region: string | undefined;

function bucket(): { client: S3Client; name: string } | null {
  const name = runtimeEnv("BUCKET_NAME");
  if (!name) return null;
  const region = runtimeEnv("BUCKET_REGION") ?? runtimeEnv("AWS_REGION");
  if (!s3 || s3Region !== region) {
    s3 = new S3Client({
      region,
      requestHandler: { connectionTimeout: 3000, requestTimeout: BACKEND_TIMEOUT_MS },
    });
    s3Region = region;
  }
  return { client: s3, name };
}

/** Where new media is kept on this server. */
export function mediaStorage(): MediaStore {
  return bucket() ? "s3" : "table";
}

/** For /api/health: is the configured bucket reachable? null when there is no bucket. */
export async function bucketReachable(timeoutMs: number): Promise<boolean | null> {
  const b = bucket();
  if (!b) return null;
  try {
    await b.client.send(new HeadBucketCommand({ Bucket: b.name }), { abortSignal: AbortSignal.timeout(timeoutMs) });
    return true;
  } catch {
    return false;
  }
}

/** A new random key; never built from a file name. */
export function newMediaKey(houseId: string): string {
  return `${houseId}/${randomUUID()}`;
}

function s3Key(key: string): string {
  return `media/${key}`;
}

/**
 * Counts `bytes` of a new file against the house's 200 MB, in one statement.
 * False when the house has no room left.
 */
export async function reserveHouseMedia(admin: Admin, houseId: string, bytes: number): Promise<boolean> {
  const { data, error } = await admin.rpc("reserve_house_media", {
    p_house: houseId, p_bytes: bytes, p_limit: MAX_HOUSE_MEDIA_BYTES,
  });
  if (error) throw backendError("reserve media", error);
  return typeof data === "number";
}

/** Gives back `bytes` once their file is deleted. Logged, never thrown: a lost release only over-counts. */
export async function releaseHouseMedia(admin: Admin, houseId: string, bytes: number): Promise<void> {
  if (bytes <= 0) return;
  const { error } = await admin.rpc("release_house_media", { p_house: houseId, p_bytes: bytes });
  if (error) console.error(`[api] release media failed: ${error.code ?? "unknown"}`);
}

/** Stores the bytes and returns where they went. */
export async function putMedia(admin: Admin, houseId: string, key: string, bytes: Uint8Array, type: string): Promise<MediaStore> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) throw new Error("media size out of range");
  const b = bucket();
  if (b) {
    await b.client.send(new PutObjectCommand({
      Bucket: b.name, Key: s3Key(key), Body: bytes, ContentType: type, ContentLength: bytes.byteLength,
    }));
    return "s3";
  }
  for (let part = 0, at = 0; at < bytes.byteLength; part += 1, at += PART_BYTES) {
    const chunk = Buffer.from(bytes.subarray(at, Math.min(at + PART_BYTES, bytes.byteLength)));
    const { error } = await admin.from("media").insert({
      house_id: houseId, key, part, type, bytes: bytes.byteLength, data: `\\x${chunk.toString("hex")}`,
    });
    if (error) {
      await deleteMedia(admin, [key], "table").catch(() => undefined);
      throw backendError("store media", error);
    }
  }
  return "table";
}

export interface MediaObject {
  /** Size of the whole object. */
  size: number;
  /** The bytes sent: the whole object, or the asked-for range. */
  range: ByteRange | null;
  body: ReadableStream<Uint8Array> | Uint8Array;
}

function hexBytes(value: unknown): Buffer {
  const text = typeof value === "string" ? value : "";
  return Buffer.from(text.startsWith("\\x") ? text.slice(2) : text, "hex");
}

/**
 * The object kept in `store`, or the part of it `rangeHeader` asks for; null
 * when there is none; `unsatisfiable` (with the object's size) for a range
 * outside it.
 */
export async function getMedia(
  admin: Admin,
  key: string,
  store: MediaStore,
  rangeHeader: string | null,
): Promise<MediaObject | null | { unsatisfiable: true; size: number }> {
  if (store === "s3") {
    const b = bucket();
    if (!b) throw backendError("read media", { code: "no_bucket" });
    let size: number;
    try {
      const head = await b.client.send(new HeadObjectCommand({ Bucket: b.name, Key: s3Key(key) }));
      size = head.ContentLength ?? 0;
    } catch (e) {
      const name = typeof e === "object" && e !== null && "name" in e ? String(e.name) : "";
      if (name === "NotFound" || name === "NoSuchKey") return null;
      throw backendError("read media", { code: name || "s3" });
    }
    const range = parseRange(rangeHeader, size);
    if (range === "unsatisfiable") return { unsatisfiable: true, size };
    const got = await b.client.send(new GetObjectCommand({
      Bucket: b.name, Key: s3Key(key), Range: range ? `bytes=${range.start}-${range.end}` : undefined,
    }));
    if (!got.Body) return null;
    return { size, range, body: got.Body.transformToWebStream() as ReadableStream<Uint8Array> };
  }

  const meta = await admin.from("media").select("bytes").eq("key", key).eq("part", 0).maybeSingle();
  if (meta.error) throw backendError("read media", meta.error);
  if (!meta.data) return null;
  const size = meta.data.bytes;
  const range = parseRange(rangeHeader, size);
  if (range === "unsatisfiable") return { unsatisfiable: true, size };
  const start = range?.start ?? 0;
  const end = range?.end ?? size - 1;
  const first = Math.floor(start / PART_BYTES);
  const last = Math.floor(end / PART_BYTES);
  const pieces: Buffer[] = [];
  for (let part = first; part <= last; part += 1) {
    const row = await admin.from("media").select("data").eq("key", key).eq("part", part).maybeSingle();
    if (row.error) throw backendError("read media part", row.error);
    if (!row.data) return null;
    pieces.push(hexBytes(row.data.data));
  }
  const joined = Buffer.concat(pieces);
  const offset = first * PART_BYTES;
  const body = new Uint8Array(joined.subarray(start - offset, end - offset + 1));
  return { size, range, body };
}

/** Removes objects by key from `store`. Missing ones are ignored. */
export async function deleteMedia(admin: Admin, keys: string[], store: MediaStore): Promise<void> {
  if (keys.length === 0) return;
  if (store === "s3") {
    const b = bucket();
    if (!b) throw backendError("delete media", { code: "no_bucket" });
    const out = await b.client.send(new DeleteObjectsCommand({
      Bucket: b.name, Delete: { Objects: keys.map((k) => ({ Key: s3Key(k) })), Quiet: true },
    }));
    if (out.Errors && out.Errors.length > 0) throw backendError("delete media", { code: out.Errors[0]?.Code ?? "s3" });
    return;
  }
  const { error } = await admin.from("media").delete().in("key", keys);
  if (error) throw backendError("delete media", error);
}

/**
 * Removes every S3 object of a house that is already deleted. Its rows in
 * the media table went with the house (on delete cascade).
 */
export async function deleteHouseObjects(houseId: string): Promise<void> {
  const b = bucket();
  if (!b) return;
  let token: string | undefined;
  do {
    const page = await b.client.send(new ListObjectsV2Command({
      Bucket: b.name, Prefix: `media/${houseId}/`, ContinuationToken: token,
    }));
    const objects = (page.Contents ?? []).flatMap((o) => (o.Key ? [{ Key: o.Key }] : []));
    if (objects.length > 0) {
      await b.client.send(new DeleteObjectsCommand({ Bucket: b.name, Delete: { Objects: objects, Quiet: true } }));
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
}

/** A pin's file, for deleting it: its key, where it is kept and its size. */
export interface StoredFile {
  key: string;
  store: MediaStore;
  bytes: number;
}

/**
 * Deletes files of a house after their pins are gone, best effort: each
 * deleted file gives its bytes back to the house's counter; a file that
 * could not be deleted stays counted and is logged by code only.
 */
export async function deleteFilesOf(admin: Admin, houseId: string, files: StoredFile[]): Promise<void> {
  for (const store of ["s3", "table"] as const) {
    const mine = files.filter((f) => f.store === store);
    if (mine.length === 0) continue;
    try {
      await deleteMedia(admin, mine.map((f) => f.key), store);
      await releaseHouseMedia(admin, houseId, mine.reduce((sum, f) => sum + f.bytes, 0));
    } catch (e) {
      const code = typeof e === "object" && e !== null && "code" in e ? String(e.code) : "unknown";
      console.error(`[api] delete media failed: ${code}`);
    }
  }
}

/** The stored files of pins rows (those with media). */
export function filesOf(rows: { media_key: string | null; media_store: string | null; media_bytes: number | null }[]): StoredFile[] {
  return rows.flatMap((r) => (r.media_key
    ? [{ key: r.media_key, store: r.media_store === "s3" ? "s3" as const : "table" as const, bytes: r.media_bytes ?? 0 }]
    : []));
}
