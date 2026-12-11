"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useId, useState } from "react";
import { translate } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";
import styles from "./share.module.css";

interface InviteSummary {
  id: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  joinedCount: number;
  maxJoins: number;
  state: "live" | "revoked" | "expired" | "full";
}

type List = { status: "loading" } | { status: "ready"; invites: InviteSummary[] } | { status: "error"; reason: string };

const STATE_KEY: Record<InviteSummary["state"], string> = {
  live: "share.stateLive",
  revoked: "share.stateRevoked",
  expired: "share.stateExpired",
  full: "share.stateFull",
};

async function api<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; reason: string | null }> {
  try {
    const response = await fetch(url, { cache: "no-store", ...init });
    const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    if (response.ok && data) return { ok: true, data };
    return { ok: false, reason: data?.error ?? null };
  } catch {
    return { ok: false, reason: null };
  }
}

/**
 * The owner's invite links for one house: make one (shown once, with a copy
 * button and a QR code), see who joined, switch one off. Standalone; the
 * house screen mounts it in its Share tab.
 */
export function InvitePanel({ houseId, locale }: { houseId: string; locale: Locale }) {
  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale]);
  const [list, setList] = useState<List>({ status: "loading" });
  const [fresh, setFresh] = useState<{ url: string; qr: string | null } | null>(null);
  const [busy, setBusy] = useState<"create" | string | null>(null);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const linkId = useId();
  const titleId = useId();

  const date = useCallback(
    (iso: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium" }).format(new Date(iso)),
    [locale],
  );

  useEffect(() => {
    let live = true;
    void api<{ invites: InviteSummary[] }>(`/api/invites?house=${encodeURIComponent(houseId)}`).then((got) => {
      if (!live) return;
      setList(got.ok ? { status: "ready", invites: got.data.invites } : { status: "error", reason: got.reason ?? "" });
    });
    return () => {
      live = false;
    };
  }, [houseId, attempt]);

  const unavailable = t("share.unavailable");

  async function create() {
    setBusy("create");
    setError(null);
    setCopy("idle");
    const got = await api<{ invite: InviteSummary; path: string }>("/api/invites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ houseId }),
    });
    setBusy(null);
    if (!got.ok) {
      setError(t("share.error", { reason: got.reason ?? unavailable }));
      return;
    }
    // Built from the page's own origin, so it is the address the family will open.
    const url = `${window.location.origin}${got.data.path}`;
    let qr: string | null = null;
    try {
      qr = await QRCode.toDataURL(url, { margin: 2, scale: 6, color: { dark: "#161c1a", light: "#e3e2da" } });
    } catch {
      qr = null;
    }
    setFresh({ url, qr });
    setList((old) => (old.status === "ready" ? { status: "ready", invites: [got.data.invite, ...old.invites] } : old));
  }

  async function revoke(id: string) {
    setBusy(id);
    setError(null);
    const got = await api<{ invite: InviteSummary }>(`/api/invites/${encodeURIComponent(id)}`, { method: "DELETE" });
    setBusy(null);
    if (!got.ok) {
      setError(t("share.error", { reason: got.reason ?? unavailable }));
      return;
    }
    setList((old) => (old.status === "ready"
      ? { status: "ready", invites: old.invites.map((i) => (i.id === id ? got.data.invite : i)) }
      : old));
  }

  async function copyLink() {
    if (!fresh) return;
    try {
      await navigator.clipboard.writeText(fresh.url);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <section className={styles.panel} aria-labelledby={titleId} lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <h2 id={titleId}>{t("share.panelTitle")}</h2>
      <p>{t("share.panelIntro")}</p>
      <div className={styles.row}>
        <button type="button" className="action" onClick={() => void create()} disabled={busy !== null}>
          {busy === "create" ? t("share.creating") : t("share.createLink")}
        </button>
      </div>

      {fresh ? (
        <div className={styles.block}>
          <p>{t("share.newLink")}</p>
          <label htmlFor={linkId} className="visually-hidden">{t("share.linkLabel")}</label>
          <input
            id={linkId} className={styles.link} readOnly value={fresh.url} dir="ltr"
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className={styles.row}>
            <button type="button" className="text-button" onClick={() => void copyLink()}>{t("share.copy")}</button>
            <span role="status">
              {copy === "copied" ? t("share.copied") : copy === "failed" ? t("share.copyFailed") : ""}
            </span>
          </div>
          {/* A data URL made in the browser: next/image adds nothing here. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {fresh.qr ? <img className={styles.qr} src={fresh.qr} alt={t("share.qrAlt")} width={220} height={220} /> : null}
        </div>
      ) : null}

      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      <h3>{t("share.listTitle")}</h3>
      {list.status === "loading" ? <p role="status">{t("share.loading")}</p> : null}
      {list.status === "error" ? (
        <div role="alert" className={styles.row}>
          <p>{list.reason || unavailable}</p>
          <button type="button" className="text-button" onClick={() => { setList({ status: "loading" }); setAttempt((n) => n + 1); }}>
            {t("account.retry")}
          </button>
        </div>
      ) : null}
      {list.status === "ready" ? (
        list.invites.length === 0 ? (
          <p>{t("share.noLinks")}</p>
        ) : (
          <ul className={styles.invites}>
            {list.invites.map((invite) => (
              <li key={invite.id} className={styles.invite}>
                <span className={styles.inviteState}>{t(STATE_KEY[invite.state])}</span>
                <span className={styles.meta}>
                  {t("share.linkMade", { date: date(invite.createdAt) })}
                  {" · "}
                  {t("share.joined", { n: invite.joinedCount, max: invite.maxJoins })}
                  {invite.state === "live" ? ` · ${t("share.until", { date: date(invite.expiresAt) })}` : ""}
                </span>
                {invite.state === "live" || invite.state === "full" ? (
                  <div>
                    <button
                      type="button" className="text-button" disabled={busy !== null}
                      aria-label={t("share.revokeLabel", { date: date(invite.createdAt) })}
                      onClick={() => void revoke(invite.id)}
                    >
                      {busy === invite.id ? t("share.revoking") : t("share.revoke")}
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}
