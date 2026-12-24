"use client";

import Link from "next/link";
import { HomeLink } from "@/components/i18n/HomeLink";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { errorText } from "@/lib/i18n";
import { nameFromAccount, rememberName, rememberedName } from "@/lib/personName";
import { useHydrated } from "@/lib/useHydrated";
import { useSession } from "@/lib/useSession";
import styles from "./share.module.css";

export type JoinView =
  | { state: "live" | "full"; houseTitle: string; members: { id: string; displayName: string }[] }
  | { state: "revoked" | "expired"; houseTitle: string }
  | { state: "missing" | "unavailable" };

/** The invite page: "Are you one of these?", or a name box. On success, the house. */
export function JoinPage({ token, partyCode, view }: { token?: string; partyCode?: string; view: JoinView }) {
  const t = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const session = useSession();
  /** Signed in: the account's name is used, so nobody types it again. */
  const accountName = session.status === "signed-in" ? nameFromAccount(session.user) : null;
  const [name, setName] = useState("");
  const [otherName, setOtherName] = useState(false);
  // Last time's name, for a browser that has joined a house before.
  useEffect(() => {
    const last = rememberedName();
    if (last) queueMicrotask(() => setName((was) => (was === "" ? last : was)));
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState<"revoked" | "expired" | "full" | "missing" | null>(null);
  const [pickFromList, setPickFromList] = useState(false);
  const knownList = useRef<HTMLUListElement>(null);
  const ready = useHydrated();
  const nameId = useId();
  const hintId = useId();

  /** Set at once (before the next render), so two quick presses send one request. */
  const sending = useRef(false);

  async function join(body: { name: string } | { memberId: string }) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    setPickFromList(false);
    try {
      const response = await fetch("/api/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(token ? { token, ...body } : { partyCode, ...body }),
      });
      const data = (await response.json().catch(() => null)) as
        { houseId?: string; error?: string; state?: string; code?: string } | null;
      if (response.ok && data?.houseId) {
        if ("name" in body) rememberName(body.name);
        // Stays busy while the house opens, so the form cannot be sent twice.
        router.push(`/h/${data.houseId}`);
        return;
      }
      if (response.status === 409 && data?.code === "name_taken") {
        // Someone of this house already uses the name: they should choose it from the list.
        // A 5-digit code shows no list: coming back in takes the link.
        setError(t(token ? "share.nameTaken" : "share.nameTakenCode"));
        if (token) setPickFromList(true);
        window.setTimeout(() => knownList.current?.querySelector("button")?.focus(), 0);
      } else if (data?.state === "revoked" || data?.state === "expired" || data?.state === "missing") {
        setClosed(data.state);
      } else if (data?.state === "full") {
        setError(t(token ? "share.fullNote" : "share.fullBody"));
      } else {
        setError(t("share.joinFailed", { reason: errorText(locale, data?.code ?? (response.status >= 500 ? "unavailable" : null)) }));
      }
      sending.current = false;
      setBusy(false);
    } catch {
      setError(t("share.joinFailed", { reason: errorText(locale, "unavailable") }));
      sending.current = false;
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim() === "") return;
    void join({ name: name.trim() });
  }

  const shut = closed ?? (view.state === "live" || view.state === "full" ? null : view.state);
  const bar = (
    <header className={styles.pageTop}>
      <div className="tile-strip" aria-hidden="true" />
      <div className={styles.bar}>
        <HomeLink className="back-chip">{t("account.home")}</HomeLink>
        <LanguageSwitch />
      </div>
    </header>
  );

  if (shut) {
    const key = shut === "unavailable" ? "unavailable" : shut;
    return (
      <div className={styles.page}>
        {bar}
        <main className={styles.centerWrap}>
          <section className={styles.joinCard}>
            <h1 className={styles.title}>{t(`share.${key}Title`)}</h1>
            <p className={styles.lead}>{t(`share.${key}Body`)}</p>
            <Link className="action" href="/demo">{t("share.demoLink")}</Link>
          </section>
        </main>
      </div>
    );
  }

  const open = view as Extract<JoinView, { state: "live" | "full" }>;
  return (
    <div className={styles.page}>
      {bar}
      <main className={styles.centerWrap}>
        <section className={styles.joinCard}>
          <h1 className={styles.title} dir="auto">{open.houseTitle}</h1>
          <p className={styles.lead}>{t("share.joinIntro")}</p>

          {open.members.length > 0 ? (
            <section className={styles.block} aria-labelledby="join-known">
              <h2 id="join-known">{t("share.areYou")}</h2>
              <ul ref={knownList} className={pickFromList ? `${styles.names} ${styles.namesPick}` : styles.names}>
                {open.members.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button" className="text-button" disabled={busy || !ready}
                      onClick={() => void join({ memberId: m.id })}
                    >
                      <span dir="auto">{t("share.asName", { name: m.displayName })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {open.state === "full" ? (
            <p className={styles.block}>{t(token ? "share.fullNote" : "share.fullBody")}</p>
          ) : accountName && !otherName && !pickFromList ? (
            <div className={styles.block}>
              <button type="button" className="action" disabled={busy || !ready} onClick={() => void join({ name: accountName })}>
                {busy ? t("share.joining") : t("share.joinAs", { name: accountName })}
              </button>
              <div>
                <button type="button" className="text-button" onClick={() => setOtherName(true)}>{t("share.joinAsOther")}</button>
              </div>
            </div>
          ) : (
            <form className={styles.block} method="post" onSubmit={submit}>
              <h2>{t(open.members.length > 0 ? "share.orName" : "share.firstName")}</h2>
              <div className={styles.field}>
                <label htmlFor={nameId}>{t("share.nameLabel")}</label>
                <input
                  id={nameId} className="field" name="name" autoComplete="given-name" required maxLength={60} dir="auto"
                  value={name} onChange={(e) => setName(e.target.value)} aria-describedby={hintId}
                />
                <span id={hintId} className={styles.hint}>{t("share.nameHint")}</span>
              </div>
              <div>
                <button type="submit" className="action" disabled={busy || !ready || name.trim() === ""}>
                  {busy ? t("share.joining") : t("share.joinButton")}
                </button>
              </div>
            </form>
          )}
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
        </section>
      </main>
    </div>
  );
}
