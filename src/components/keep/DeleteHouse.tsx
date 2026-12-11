"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import type { House } from "@/lib/plan/types";
import { StoreError } from "@/lib/store/types";
import type { HouseStore } from "@/lib/store/types";
import styles from "./keep.module.css";

/** Typed text counts as the title when it matches after trimming and Unicode normalisation. */
export function titleMatches(typed: string, title: string): boolean {
  return typed.trim().normalize("NFC") === title.trim().normalize("NFC") && title.trim() !== "";
}

/**
 * "Delete this house": an inline confirmation that asks for the house name
 * before the button works. Not shown for a read-only house (the demo).
 */
export function DeleteHouse({ house, store }: { house: House; store: HouseStore }) {
  const t = useT();
  const router = useRouter();
  const inputId = useId();
  const reasonId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<{ kind: "idle" } | { kind: "deleting" } | { kind: "error"; reason: string }>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);

  if (store.readOnly) return null;

  const matches = titleMatches(typed, house.title);
  const deleting = state.kind === "deleting";

  const start = () => {
    setOpen(true);
    setTyped("");
    setState({ kind: "idle" });
    window.setTimeout(() => input.current?.focus(), 0);
  };
  const cancel = () => {
    setOpen(false);
    setTyped("");
    setState({ kind: "idle" });
    window.setTimeout(() => startButton.current?.focus(), 0);
  };

  const confirm = async () => {
    if (!matches || deleting) return;
    setState({ kind: "deleting" });
    try {
      await store.deleteHouse(house.id);
      // Where the visitor's other houses are listed: a question of where the house lived, which only the mode answers.
      router.push(store.mode === "cloud" ? "/houses" : "/build");
    } catch (e) {
      const reason =
        e instanceof StoreError && e.code === "forbidden" ? t("keep.deleteForbidden")
        : e instanceof StoreError && e.code === "offline" ? t("keep.deleteOffline")
        : t("keep.reasonUnknown");
      setState({ kind: "error", reason });
    }
  };

  return (
    <div className={styles.stack}>
      <p>{t(store.mode === "cloud" ? "keep.deleteBodyCloud" : "keep.deleteBodyLocal")}</p>
      {!open ? (
        <button ref={startButton} type="button" className="text-button" onClick={start}>
          {t("keep.deleteStart")}
        </button>
      ) : (
        <form
          className={styles.confirm}
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
        >
          <label htmlFor={inputId} className={styles.label}>
            {t("keep.typeLabel")}{" "}
            <strong className={styles.titleToType} dir="auto">{house.title}</strong>
          </label>
          <input
            ref={input}
            id={inputId}
            className="field"
            type="text"
            dir="auto"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-describedby={matches ? undefined : reasonId}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
            }}
          />
          <p id={reasonId} className={matches ? "visually-hidden" : styles.status}>
            {matches ? "" : t("keep.mismatch")}
          </p>
          <div className={styles.buttons}>
            <button
              type="submit"
              className={`action ${styles.danger}`}
              aria-disabled={!matches || deleting}
              aria-describedby={matches ? undefined : reasonId}
            >
              {deleting ? t("keep.deleting") : t("keep.confirm")}
            </button>
            <button type="button" className="text-button" onClick={cancel} disabled={deleting}>
              {t("keep.cancel")}
            </button>
          </div>
          {state.kind === "error" ? (
            <p className={styles.error} role="alert">{t("keep.deleteError", { reason: state.reason })}</p>
          ) : null}
        </form>
      )}
    </div>
  );
}
