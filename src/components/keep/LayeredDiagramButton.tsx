"use client";

import { useState } from "react";
import { useLocale, useT } from "@/components/i18n/LocaleProvider";
import { houseToLayeredSvg } from "@/lib/plan/layeredSvg";
import type { House } from "@/lib/plan/types";
import { safeFileName } from "./bundle";
import styles from "./keep.module.css";

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Downloads a composite PNG (with SVG fallback) showing every relative's
 * floor plan overlaid in their distinct color plus a legend. Works offline
 * for unregistered guests as well as signed-in houses.
 */
export function LayeredDiagramButton({
  house,
  variant = "text",
}: {
  house: House;
  variant?: "action" | "secondary" | "text";
}) {
  const t = useT();
  const { locale } = useLocale();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const exportDiagram = async () => {
    if (busy) return;
    setBusy(true);
    setDone(false);
    const svgText = houseToLayeredSvg(house, locale);
    const baseName = `${safeFileName(house.title, "house")}-layers`;

    let svgUrl: string | null = null;
    try {
      const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      svgUrl = URL.createObjectURL(svgBlob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("svg load failed"));
        img.src = svgUrl!;
      });
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = (img.naturalWidth || 900) * scale;
      canvas.height = (img.naturalHeight || 700) * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);

      const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (pngBlob) {
        downloadBlob(pngBlob, `${baseName}.png`);
      } else {
        downloadBlob(svgBlob, `${baseName}.svg`);
      }
      setDone(true);
    } catch {
      const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      downloadBlob(svgBlob, `${baseName}.svg`);
      setDone(true);
    } finally {
      if (svgUrl) URL.revokeObjectURL(svgUrl);
      setBusy(false);
    }
  };

  return (
    <div className={styles.stack}>
      <button
        type="button"
        className={variant === "action" ? "action btn-block" : variant === "secondary" ? "action-secondary btn-block" : "text-button"}
        onClick={() => void exportDiagram()}
        disabled={busy}
      >
        {busy ? t("keep.layeredBusy") : t("keep.layeredButton")}
      </button>
      {done ? <p className={styles.status} role="status">{t("keep.layeredDone")}</p> : null}
    </div>
  );
}
