"use client";

import { HomeLink } from "@/components/i18n/HomeLink";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { LanguageSwitch, useT } from "@/components/i18n/LocaleProvider";
import { JoinPage } from "./JoinPage";
import type { JoinView } from "./JoinPage";
import styles from "./share.module.css";

function normalizeDigits(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\D+/g, "")
    .slice(0, 5);
}

export function CodeJoinPage() {
  const t = useT();
  const codeId = useId();
  const hintId = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ partyCode: string; view: JoinView } | null>(null);

  if (found) {
    return <JoinPage partyCode={found.partyCode} view={found.view} />;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const clean = normalizeDigits(code);
    if (clean.length !== 5) {
      setError(t("share.codeBadFormat"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/join/code", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: clean }),
      });
      const data = (await res.json().catch(() => null)) as
        | ({ state?: string; partyCode?: string; houseTitle?: string; members?: { id: string; displayName: string }[] } & { code?: string })
        | null;
      if (!res.ok || !data) {
        setError(t(data?.code === "link_missing" ? "share.codeMissing" : res.status === 429 ? "share.codesSpent" : "share.unavailable"));
        setBusy(false);
        return;
      }
      if (data.state === "revoked" || data.state === "expired") {
        setFound({ partyCode: clean, view: { state: data.state, houseTitle: data.houseTitle ?? "" } });
        return;
      }
      if ((data.state === "live" || data.state === "full") && data.houseTitle) {
        setFound({
          partyCode: clean,
          view: { state: data.state, houseTitle: data.houseTitle, members: data.members ?? [] },
        });
        return;
      }
      setError(t("share.codeMissing"));
    } catch {
      setError(t("share.unavailable"));
    }
    setBusy(false);
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageTop}>
        <div className="tile-strip" aria-hidden="true" />
        <div className={styles.bar}>
          <HomeLink className="back-chip">{t("account.home")}</HomeLink>
          <LanguageSwitch />
        </div>
      </header>
      <main className={styles.centerWrap}>
        <section className={styles.joinCard}>
          <h1 className={styles.title}>{t("share.enterCodeTitle")}</h1>
          <p className={styles.lead}>{t("share.enterCodeIntro")}</p>
          <form className={styles.block} onSubmit={submit}>
            <div className={styles.field}>
              <label htmlFor={codeId}>{t("share.enterCodeLabel")}</label>
              <input
                id={codeId}
                className={styles.codeInput}
                dir="ltr"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{5}"
                aria-describedby={hintId}
                value={code}
                onChange={(e) => setCode(normalizeDigits(e.target.value))}
                placeholder="48291"
                autoFocus
                required
              />
              <p id={hintId} className={styles.hint}>{t("share.enterCodeHint")}</p>
            </div>
            <div>
              <button type="submit" className="action" disabled={busy}>
                {busy ? t("share.findingHouse") : t("share.findHouse")}
              </button>
            </div>
            {error ? <p className={styles.error} role="alert">{error}</p> : null}
          </form>
        </section>
      </main>
    </div>
  );
}
