"use client";

import { useRef, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { StoreError } from "@/lib/store/types";
import styles from "./ListDelete.module.css";

/**
 * "Delete" beside a house in a list: one click asks, a second click deletes.
 * The caller does the deleting and refreshes its list when this resolves.
 */
export function ListDelete({ title, onDelete }: { title: string; onDelete: () => Promise<void> }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = useRef<HTMLButtonElement>(null);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onDelete();
    } catch (e) {
      const reason =
        e instanceof StoreError && e.code === "forbidden" ? t("keep.deleteForbidden")
        : e instanceof StoreError && e.code === "offline" ? t("keep.deleteOffline")
        : t("keep.reasonUnknown");
      setError(t("keep.deleteError", { reason }));
      setBusy(false);
    }
  };

  const cancel = () => {
    setAsking(false);
    setError(null);
    window.setTimeout(() => start.current?.focus(), 0);
  };

  if (!asking) {
    return (
      <button ref={start} type="button" className={`text-button ${styles.start}`} onClick={() => setAsking(true)}>
        {t("keep.listDelete")}
        <span className="visually-hidden"> {title}</span>
      </button>
    );
  }
  return (
    <div className={styles.ask} role="group" aria-label={t("keep.listAsk", { title })}>
      <p dir="auto">{t("keep.listAsk", { title })}</p>
      <div className={styles.buttons}>
        <button type="button" className={`action ${styles.danger}`} onClick={() => void confirm()} disabled={busy}>
          {busy ? t("keep.deleting") : t("keep.confirm")}
        </button>
        <button type="button" className="text-button" onClick={cancel} disabled={busy}>{t("keep.cancel")}</button>
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </div>
  );
}
