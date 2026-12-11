import "server-only";
import { randomUUID } from "node:crypto";
import {
  DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client,
} from "@aws-sdk/client-s3";
import { MAX_MEDIA_BYTES } from "../store/types.ts";
import type { Admin } from "./admin.ts";
import { backendError } from "./houses.ts";
import { parseRange } from "./validate.ts";
import type { ByteRange } from "./validate.ts";

/**
 * Photo and voice bytes. With BUCKET_NAME and BUCKET_REGION set (the s3
 * integration, or set by hand locally) objects go to S3 under
 * `media/<houseId>/<uuid>`. Without a bucket they go to the `media` table,
 * in parts small enough for the Data API's 1 MiB signed-request cap. The
 * same routes serve both; nothing else in the app knows which is used.
 */

export const MAX_HOUSE_MEDIA_BYTES = 200 * 1024 * 1024;
/** Raw bytes per database part: hex-encoded, a part stays well under 1 MiB of JSON. */
const PART_BYTES = 384 * 1024;

export { MAX_MEDIA_BYTES };

let s3: S3Client | null = null;

function bucket(): { client: S3Client; name: string } | null {
  const name = process.env.BUCKET_NAME;
  if (!name) return null;
  s3 ??= new S3Client({ region: process.env.BUCKET_REGION || process.env.AWS_REGION });
  return { client: s3, name };
}

/** Where media is kept on this server. */
export function mediaStorage(): "s3" | "table" {
  return bucket() ? "s3" : "table";
}

/** A new random key; never built from a file name. */
export function newMediaKey(houseId: string): string {
  return `${houseId}/${randomUUID()}`;
}

function s3Key(key: string): string {
  return `media/${key}`;
}

/** Bytes of media the house already holds (from its pins). */
export async function houseMediaBytes(admin: Admin, houseId: string): Promise<number> {
  const { data, error } = await admin.from("pins").select("media_bytes").eq("house_id", houseId)
    .not("media_bytes", "is", null);
  if (error) throw backendError("sum media", error);
  return (data ?? []).reduce((sum, row) => sum + (row.media_bytes ?? 0), 0);
}

export async function putMedia(admin: Admin, houseId: string, key: string, bytes: Uint8Array, type: string): Promise<void> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) throw new Error("media size out of range");
  const b = bucket();
  if (b) {
    await b.client.send(new PutObjectCommand({
      Bucket: b.name, Key: s3Key(key), Body: bytes, ContentType: type, ContentLength: bytes.byteLength,
    }));
    return;
  }
  for (let part = 0, at = 0; at < bytes.byteLength; part += 1, at += PART_BYTES) {
    const chunk = Buffer.from(bytes.subarray(at, Math.min(at + PART_BYTES, bytes.byteLength)));
    const { error } = await admin.from("media").insert({
      house_id: houseId, key, part, type, bytes: bytes.byteLength, data: `\\x${chunk.toString("hex")}`,
    });
    if (error) {
      await deleteMedia(admin, [key]).catch(() => undefined);
      throw backendError("store media", error);
    }
  }
}

export interface MediaObject {
  type: string;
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

/** The object, or the part of it `rangeHeader` asks for; null when there is none. */
export async function getMedia(
  admin: Admin,
  key: string,
  rangeHeader: string | null,
): Promise<MediaObject | null | "unsatisfiable"> {
  const b = bucket();
  if (b) {
    let size: number;
    let type: string;
    try {
      const head = await b.client.send(new HeadObjectCommand({ Bucket: b.name, Key: s3Key(key) }));
      size = head.ContentLength ?? 0;
      type = head.ContentType ?? "application/octet-stream";
    } catch (e) {
      const name = typeof e === "object" && e !== null && "name" in e ? String(e.name) : "";
      if (name === "NotFound" || name === "NoSuchKey") return null;
      throw e;
    }
    const range = parseRange(rangeHeader, size);
    if (range === "unsatisfiable") return range;
    const got = await b.client.send(new GetObjectCommand({
      Bucket: b.name, Key: s3Key(key), Range: range ? `bytes=${range.start}-${range.end}` : undefined,
    }));
    if (!got.Body) return null;
    return { type, size, range, body: got.Body.transformToWebStream() as ReadableStream<Uint8Array> };
  }

  const meta = await admin.from("media").select("type, bytes").eq("key", key).eq("part", 0).maybeSingle();
  if (meta.error) throw backendError("read media", meta.error);
  if (!meta.data) return null;
  const size = meta.data.bytes;
  const range = parseRange(rangeHeader, size);
  if (range === "unsatisfiable") return range;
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
  return { type: meta.data.type, size, range, body };
}

/** Removes objects by key. Missing ones are ignored. */
export async function deleteMedia(admin: Admin, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const b = bucket();
  if (b) {
    await b.client.send(new DeleteObjectsCommand({
      Bucket: b.name, Delete: { Objects: keys.map((k) => ({ Key: s3Key(k) })), Quiet: true },
    }));
    return;
  }
  const { error } = await admin.from("media").delete().in("key", keys);
  if (error) throw backendError("delete media", error);
}

/** Removes every object of a house (its rows in the media table go with the house). */
export async function deleteHouseMedia(admin: Admin, houseId: string): Promise<void> {
  const b = bucket();
  if (!b) {
    const { error } = await admin.from("media").delete().eq("house_id", houseId);
    if (error) throw backendError("delete house media", error);
    return;
  }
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
