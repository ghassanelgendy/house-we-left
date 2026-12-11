"use client";

import { useRef, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import type { House } from "@/lib/plan/types";
import type { HouseStore } from "@/lib/store/types";
import { createZip } from "@/lib/zip";
import type { ZipEntry } from "@/lib/zip";
import { mediaPath, pinsWithMedia, planFiles, readmeText, zipName } from "./bundle";
import styles from "./keep.module.css";

type Status =
  | { kind: "idle" }
  | { kind: "packing"; n: number; total: number }
  | { kind: "zipping" }
  | { kind: "done"; name: string; missing: number }
  | { kind: "error"; reason: string };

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

/** Hands the bytes to the browser as a download. */
function save(bytes: Uint8Array, name: string): void {
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" });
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

/**
 * "Download everything": a ZIP made in the browser with house.json, a
 * drawing of each version, README.txt and every photo and recording.
 */
export function ExportButton({ house, store }: { house: House; store: HouseStore }) {
  const t = useT();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = useRef(false);

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const now = new Date();
      const encoder = new TextEncoder();
      const plans = planFiles(house);
      const media = pinsWithMedia(house);
      const total = media.length + plans.length + 2;
      let n = 0;
      const step = () => setStatus({ kind: "packing", n: ++n, total });

      const files: ZipEntry[] = [];
      step();
      files.push({ name: "house.json", data: encoder.encode(JSON.stringify(house, null, 2) + "\n"), date: now });
      for (const plan of plans) {
        step();
        files.push({ name: plan.name, data: encoder.encode(plan.text), date: now });
      }
      const missing: string[] = [];
      for (const pin of media) {
        step();
        const path = mediaPath(pin);
        const bytes = await fetchMedia(store, house.id, pin.mediaKey as string);
        if (bytes) files.push({ name: path, data: bytes, date: new Date(pin.createdAt) });
        else missing.push(path);
      }
      step();
      files.push({
        name: "README.txt",
        data: encoder.encode(readmeText(house, plans.map((p) => p.name), missing, now)),
        date: now,
      });

      setStatus({ kind: "zipping" });
      // Lets the status paint before the (synchronous) packing starts.
      await new Promise((resolve) => window.setTimeout(resolve, 0));
      let zip: Uint8Array;
      try {
        zip = createZip(files);
      } catch {
        setStatus({ kind: "error", reason: t("keep.reasonTooBig") });
        return;
      }
      const name = zipName(house);
      save(zip, name);
      setStatus({ kind: "done", name, missing: missing.length });
    } catch {
      setStatus({ kind: "error", reason: t("keep.reasonUnknown") });
    } finally {
      busy.current = false;
    }
  };

  const working = status.kind === "packing" || status.kind === "zipping";
  const message =
    status.kind === "packing" ? t("keep.packing", { n: status.n, total: status.total })
    : status.kind === "zipping" ? t("keep.zipping")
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
        className="action"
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
    </div>
  );
}
