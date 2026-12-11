"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { MAX_DESCRIPTION } from "@/lib/describe/prompt";
import { dirOf, translate } from "@/lib/i18n";
import { validateRoomGraph } from "@/lib/plan/graph";
import type { Locale, RoomGraph } from "@/lib/plan/types";
import styles from "./DescribeForm.module.css";

export interface DescribeFormProps {
  locale: Locale;
  /** Called with a checked room graph; the caller places it and opens the editor. */
  onGraph: (graph: RoomGraph) => void;
  /** The server's DESCRIBE_ENABLED switch. When false nothing is rendered. */
  enabled: boolean;
}

type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "done"; count: number }
  | { kind: "error"; code: string };

const KNOWN_ERRORS = new Set(["empty", "signed_out", "rate_limited", "invalid", "unavailable"]);

/** The code a failed answer stands for; "not_found" means the switch is off, shown as unavailable. */
function codeOf(status: number, body: unknown): string {
  const code = typeof body === "object" && body !== null && "code" in body ? String(body.code) : "";
  if (code === "not_found") return "unavailable";
  if (KNOWN_ERRORS.has(code)) return code;
  if (status === 401) return "signed_out";
  if (status === 429) return "rate_limited";
  return status >= 500 ? "unavailable" : "generic";
}

/**
 * "Describe your house": a textarea and one button that ask /api/describe
 * for a room graph. The text stays in the box whatever happens, so a person
 * sent to the wizard after an error does not lose it.
 */
export function DescribeForm({ locale, onGraph, enabled }: DescribeFormProps) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, `describe.${key}`, vars);
  const ids = { title: useId(), text: useId(), hint: useId(), counter: useId(), status: useId() };
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  if (!enabled) return null;

  const count = [...text].length;
  const over = count - MAX_DESCRIPTION;
  const busy = status.kind === "busy";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (text.trim() === "") return setStatus({ kind: "error", code: "empty" });
    if (over > 0) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStatus({ kind: "busy" });
    try {
      const response = await fetch("/api/describe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, locale }),
        signal: controller.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) return setStatus({ kind: "error", code: codeOf(response.status, body) });
      const checked = validateRoomGraph(typeof body === "object" && body !== null && "graph" in body ? body.graph : null);
      if (!checked.ok) return setStatus({ kind: "error", code: "invalid" });
      setStatus({ kind: "done", count: checked.graph.rooms.length });
      onGraph(checked.graph);
    } catch {
      if (!controller.signal.aborted) setStatus({ kind: "error", code: "unavailable" });
    }
  }

  const message = status.kind === "busy"
    ? t("formBusy")
    : status.kind === "done"
      ? t("formDone", { count: status.count })
      : "";
  const error = status.kind === "error" ? t(`formErr_${KNOWN_ERRORS.has(status.code) ? status.code : "generic"}`) : "";

  return (
    <section className={styles.form} aria-labelledby={ids.title} dir={dirOf(locale)} lang={locale}>
      <h2 id={ids.title} className="heading">{t("formTitle")}</h2>
      <form className={styles.body} onSubmit={submit} noValidate>
        <label className={styles.label} htmlFor={ids.text}>{t("formLabel")}</label>
        <p id={ids.hint} className={styles.hint}>{t("formHint")}</p>
        <textarea
          id={ids.text}
          className={`field ${styles.text}`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (status.kind === "error") setStatus({ kind: "idle" });
          }}
          rows={7}
          dir="auto"
          aria-describedby={`${ids.hint} ${ids.counter}`}
          aria-invalid={over > 0 || undefined}
          readOnly={busy}
        />
        <p id={ids.counter} className={over > 0 ? styles.over : styles.counter}>
          {over > 0 ? t("formOver", { over }) : t("formCounter", { count, max: MAX_DESCRIPTION })}
        </p>
        <p className={styles.guess}>{t("formGuess")}</p>
        <div className={styles.row}>
          <button type="submit" className="action" disabled={busy || over > 0} aria-describedby={ids.status}>
            {t("formSubmit")}
          </button>
        </div>
        <p id={ids.status} className={styles.status} role="status" aria-live="polite">{message}</p>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        <p className={styles.hint}>{t("formOnlyText")}</p>
      </form>
    </section>
  );
}
