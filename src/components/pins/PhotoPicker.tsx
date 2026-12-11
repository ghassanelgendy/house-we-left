"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { downscaleImage } from "@/lib/media/downscale";
import { allowedMediaType } from "@/lib/media/mediaTypes";
import { MAX_MEDIA_BYTES } from "@/lib/store/types";
import styles from "./Pins.module.css";

export interface PhotoPickerProps {
  /** Called with the photo, already made smaller, or with null when it is removed. */
  onChange: (photo: Blob | null) => void;
}

type Picked =
  | { status: "empty" }
  | { status: "working" }
  | { status: "ready"; url: string; name: string }
  | { status: "error"; message: string };

/** Choose a picture; it is shown, then shrunk to 1600 pixels before it is handed back. */
export function PhotoPicker({ onChange }: PhotoPickerProps) {
  const t = useT();
  const id = useId();
  const input = useRef<HTMLInputElement | null>(null);
  const [picked, setPicked] = useState<Picked>({ status: "empty" });
  const attempt = useRef(0);

  const url = picked.status === "ready" ? picked.url : null;
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const mine = ++attempt.current;
    onChange(null);
    if (!file) {
      setPicked({ status: "empty" });
      return;
    }
    // Any picture may be picked (it is redrawn as JPEG or WebP); an SVG never.
    if (!file.type.startsWith("image/") || file.type.toLowerCase().includes("svg")) {
      setPicked({ status: "error", message: t("pins.fileNotImage") });
      e.target.value = "";
      return;
    }
    setPicked({ status: "working" });
    let blob: Blob;
    try {
      blob = await downscaleImage(file);
    } catch {
      // Some pictures (a drawing, or a type this browser cannot redraw) are kept as they are when small enough.
      if (file.size > MAX_MEDIA_BYTES) {
        if (attempt.current === mine) setPicked({ status: "error", message: t("pins.photoUnreadable") });
        return;
      }
      blob = file;
    }
    if (attempt.current !== mine) return;
    // What is kept must be on the same list the server accepts (src/lib/media/mediaTypes.ts).
    if (!allowedMediaType(blob.type, "photo")) {
      setPicked({ status: "error", message: t("pins.fileNotImage") });
      return;
    }
    if (blob.size > MAX_MEDIA_BYTES) {
      setPicked({ status: "error", message: t("pins.fileTooBig") });
      return;
    }
    setPicked({ status: "ready", url: URL.createObjectURL(blob), name: file.name });
    onChange(blob);
  };

  const remove = () => {
    attempt.current++;
    setPicked({ status: "empty" });
    onChange(null);
    if (input.current) {
      input.current.value = "";
      input.current.focus();
    }
  };

  return (
    <div className={styles.photoPicker}>
      {picked.status === "ready" ? (
        // A local object URL of the visitor's own picture; next/image has nothing to optimise here.
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.preview} src={picked.url} alt={t("pins.previewAlt")} />
      ) : null}
      <div className={styles.fileRow}>
        <input ref={input} id={id} className={styles.file} type="file" accept="image/*" onChange={(e) => void onFile(e)} />
        <label className={styles.fileLabelStrong} htmlFor={id}>
          {t(picked.status === "ready" ? "pins.choosePhotoAgain" : "pins.choosePhoto")}
        </label>
        {picked.status === "ready" ? (
          <button type="button" className="text-button" onClick={remove}>{t("pins.removePhoto")}</button>
        ) : null}
      </div>
      <p className={picked.status === "error" ? styles.error : styles.quiet} role={picked.status === "error" ? "alert" : "status"}>
        {picked.status === "working" ? t("pins.photoWorking")
          : picked.status === "error" ? picked.message
          : picked.status === "ready" ? t("pins.photoReady", { name: picked.name })
          : t("pins.photoHint")}
      </p>
    </div>
  );
}
