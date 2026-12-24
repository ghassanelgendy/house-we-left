"use client";

import { useRef, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import type { House } from "@/lib/plan/types";
import type { HouseStore } from "@/lib/store/types";
import { crc32Chunked, createZipParts } from "@/lib/zip";
import type { ZipEntry } from "@/lib/zip";
import { MEDIA_CONCURRENCY, allChat, chatText, mapBounded, mediaPath, memoriesText, pinsWithMedia, planFiles, readmeText, zipName } from "./bundle";
import styles from "./keep.module.css";

type Status =
  | { kind: "idle" }
  | { kind: "packing"; n: number; total: number }
  | { kind: "big"; mb: number }
  | { kind: "zipping" }
  | { kind: "done"; name: string; missing: number }
  | { kind: "error"; reason: string };

/** Above this many bytes the person is asked before the ZIP is made (it needs about as much memory again). */
export const BIG_EXPORT_BYTES = 150 * 1024 * 1024;

/** Fetches one media file; null when the store or the network does not have it. */
async function fetchMedia(store: HouseStore, houseId: string, mediaKey: string): Promise<Uint8Array | null> {
  try {
    const url = await store.mediaUrl(houseId, mediaKey);
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/** Hands the archive to the browser as a download. */
function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  // Some browsers read the URL after the click returns.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Files gathered and waiting to be packed (while a large download is being confirmed). */
interface Gathered { files: ZipEntry[]; missing: number; name: string }

/**
 * "Download everything": a ZIP made in the browser with house.json, a
 * drawing of each version, the family chat, README.txt and every photo and recording. The
 * ZIP is a Blob of parts (headers and the files' own bytes), so the house
 * is not copied into one big buffer first.
 */
export function ExportButton({ house, store }: { house: House; store: HouseStore }) {
  const t = useT();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = useRef(false);
  const held = useRef<Gathered | null>(null);

  /** Makes the ZIP from gathered files and lets go of them. */
  const pack = async (gathered: Gathered) => {
    setStatus({ kind: "zipping" });
    // Lets the status paint before the packing starts.
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    let blob: Blob;
    try {
      blob = new Blob(createZipParts(gathered.files), { type: "application/zip" });
    } catch {
      setStatus({ kind: "error", reason: t("keep.reasonTooBig") });
      return;
    } finally {
      // The Blob holds its own copy; the arrays can go.
      gathered.files.length = 0;
    }
    save(blob, gathered.name);
    setStatus({ kind: "done", name: gathered.name, missing: gathered.missing });
  };

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    held.current = null;
    try {
      const now = new Date();
      const encoder = new TextEncoder();
      const plans = planFiles(house);
      const media = pinsWithMedia(house);
      const listChat = store.listChat?.bind(store);
      const total = media.length + plans.length + 3 + (listChat ? 1 : 0);
      const missing: string[] = [];
      let n = 0;
      const step = () => setStatus({ kind: "packing", n: ++n, total });

      const files: ZipEntry[] = [];
      let bytes = 0;
      step();
      files.push({ name: "house.json", data: encoder.encode(JSON.stringify(house, null, 2) + "\n"), date: now });
      step();
      files.push({ name: "memories.txt", data: encoder.encode(memoriesText(house)), date: now });
      for (const plan of plans) {
        step();
        files.push({ name: plan.name, data: encoder.encode(plan.text), date: now });
      }
      let hasChat = false;
      if (listChat) {
        step();
        try {
          const lines = await allChat((after) => listChat(house.id, null, after));
          hasChat = lines.length > 0;
          if (hasChat) files.push({ name: "chat.txt", data: encoder.encode(chatText(house, lines)), date: now });
        } catch {
          missing.push("chat.txt");
        }
      }
      const fetched = await mapBounded(media, MEDIA_CONCURRENCY, async (pin) => {
        const path = mediaPath(pin);
        const data = await fetchMedia(store, house.id, pin.mediaKey as string);
        if (!data) {
          step();
          return { path, entry: null };
        }
        // Checked a chunk at a time, with pauses, so the page keeps answering.
        const crc = await crc32Chunked(data);
        step();
        return {
          path,
          entry: { name: path, data, date: new Date(pin.createdAt), crc } satisfies ZipEntry,
        };
      });
      for (const item of fetched) {
        if (!item.entry) {
          missing.push(item.path);
        } else {
          bytes += item.entry.data.length;
          files.push(item.entry);
        }
      }
      step();
      files.push({
        name: "README.txt",
        data: encoder.encode(readmeText(house, plans.map((p) => p.name), missing, now, hasChat)),
        date: now,
      });

      const gathered: Gathered = { files, missing: missing.length, name: zipName(house) };
      if (bytes > BIG_EXPORT_BYTES) {
        // Asked first: making the ZIP needs about this much memory again.
        held.current = gathered;
        setStatus({ kind: "big", mb: Math.round(bytes / (1024 * 1024)) });
        return;
      }
      await pack(gathered);
    } catch {
      setStatus({ kind: "error", reason: t("keep.reasonUnknown") });
    } finally {
      busy.current = false;
    }
  };

  const goOn = async () => {
    const gathered = held.current;
    held.current = null;
    if (!gathered || busy.current) return;
    busy.current = true;
    try {
      await pack(gathered);
    } catch {
      setStatus({ kind: "error", reason: t("keep.reasonUnknown") });
    } finally {
      busy.current = false;
    }
  };

  const stop = () => {
    held.current = null;
    setStatus({ kind: "idle" });
  };

  const working = status.kind === "packing" || status.kind === "zipping" || status.kind === "big";
  const message =
    status.kind === "packing" ? t("keep.packing", { n: status.n, total: status.total })
    : status.kind === "zipping" ? t("keep.zipping")
    : status.kind === "big" ? t("keep.bigWarning", { mb: status.mb })
    : status.kind === "done"
      ? status.missing > 0
        ? t("keep.packedMissing", { name: status.name, count: status.missing })
        : t("keep.packed", { name: status.name })
    : status.kind === "error" ? t("keep.downloadError", { reason: status.reason })
    : "";

  return (
    <div className={styles.stack}>
      <button
        type="button"
        className="action btn-block"
        onClick={() => void run()}
        aria-disabled={working || undefined}
      >
        {t("keep.downloadButton")}
      </button>
      <p
        className={status.kind === "error" ? styles.error : styles.status}
        role={status.kind === "error" ? "alert" : "status"}
      >
        {message}
      </p>
      {status.kind === "big" ? (
        <div className={styles.buttons}>
          <button type="button" className="action" onClick={() => void goOn()}>{t("keep.bigContinue")}</button>
          <button type="button" className="text-button" onClick={stop}>{t("keep.bigStop")}</button>
        </div>
      ) : null}
    </div>
  );
}
