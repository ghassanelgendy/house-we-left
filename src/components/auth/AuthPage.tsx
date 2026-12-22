"use client";

import Link from "next/link";
import { HomeLink } from "@/components/i18n/HomeLink";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { LanguageSwitch, useT } from "@/components/i18n/LocaleProvider";
import { backend, backendConfigured } from "@/lib/backend";
import { safeNext } from "@/lib/safeNext";
import { useHydrated } from "@/lib/useHydrated";
import { primeSession } from "@/lib/useSession";
import { AuthFrame } from "./AuthFrame";
import styles from "./auth.module.css";

type Mode = "sign-in" | "sign-up";

type AuthErrorLike = { code?: string; status?: number } | null | undefined;

/** The skill's sign-in error codes, as messages a person can act on. */
function messageKey(error: AuthErrorLike): string {
  if (!error) return "account.errGeneric";
  if (error.status === 0) return "account.unavailableBody";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_PASSWORD":
    case "USER_NOT_FOUND":
      return "account.errBadLogin";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "account.errExists";
    case "PASSWORD_TOO_SHORT":
      return "account.errShortPassword";
    case "PASSWORD_TOO_LONG":
      return "account.errLongPassword";
    case "INVALID_EMAIL":
      return "account.errEmail";
  }
  if (error.status === 429) return "account.errTooMany";
  if ((error.status ?? 0) >= 500) return "account.unavailableBody";
  return "account.errGeneric";
}

/** Sign in or make an account with email and password. */
export function AuthPage({ initialMode, next: nextProp }: { initialMode?: Mode; next?: string }) {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const resolvedMode: Mode = initialMode ?? (searchParams.get("mode") === "sign-up" ? "sign-up" : "sign-in");
  const next = nextProp ?? searchParams.get("next") ?? undefined;
  const [mode, setMode] = useState<Mode>(resolvedMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  // Until the page is interactive the form cannot be sent: a plain browser submit would put the password in the URL.
  const ready = useHydrated();
  const ids = { name: useId(), email: useId(), password: useId(), nameHint: useId(), passwordHint: useId(), error: useId() };

  // Inlined at build time, so the server and the browser agree on it.
  const configured = backendConfigured();
  const off = unavailable || !configured;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const c = backend();
    if (!c) {
      setUnavailable(true);
      return;
    }
    if (mode === "sign-up" && name.trim() === "") {
      setError(t("account.errName"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let result = mode === "sign-in"
        ? await c.auth.signIn.email({ email: email.trim(), password })
        : await c.auth.signUp.email({ email: email.trim(), password, name: name.trim() });
      // A new account goes straight in: when sign-up gave no session, sign in with the same details.
      if (mode === "sign-up" && !result.error && !result.data?.session) {
        const direct = await c.auth.signIn.email({ email: email.trim(), password });
        if (!direct.error && direct.data?.session) result = direct;
      }
      if (result.error) {
        if (result.error.status === 0) setUnavailable(true);
        else setError(t(messageKey(result.error)));
        return;
      }
      if (mode === "sign-up" && !result.data?.session) {
        // Email verification is on: the account exists once the link is opened.
        setSentTo(email.trim());
        setMode("sign-in");
        return;
      }
      // Seed the client session cache so /houses starts loading houses immediately without another getSession() hop.
      const u = result.data?.session?.user;
      if (u) primeSession({ id: u.id, email: u.email ?? null, name: u.name ?? null });
      // Only paths on this site are followed after sign-in.
      // The houses page saves this browser's houses to the account, so the build screen hands over to it.
      const target = safeNext(next, window.location.origin);
      router.push(target === "/build" ? "/houses" : target);
    } catch {
      setError(t("account.errGeneric"));
    } finally {
      setBusy(false);
    }
  }

  const switchTo = (to: Mode) => {
    setMode(to);
    setError(null);
  };

  return (
    <AuthFrame>
      <div className={styles.bar}>
        <HomeLink className="back-chip">{t("account.home")}</HomeLink>
        <LanguageSwitch />
      </div>
      {off ? (
        <section className={styles.status} aria-labelledby="auth-off">
          <h1 id="auth-off" className={`${styles.title} ${styles.titleSentence}`}>{t("account.unavailableTitle")}</h1>
          <p className={styles.lead}>{t("account.unavailableBody")}</p>
          <div className="btn-stack">
            <Link className="action" href="/demo">{t("account.demoLink")}</Link>
            <Link className="action-secondary" href="/build">{t("account.buildLink")}</Link>
            {configured ? (
              <button type="button" className="action-secondary" onClick={() => setUnavailable(false)}>{t("account.retry")}</button>
            ) : null}
          </div>
        </section>
      ) : (
        <section className={styles.card} aria-labelledby="auth-title">
          <div className={styles.modeTabs} role="tablist" aria-label={t("account.signInTitle")}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "sign-in"}
              className={`${styles.modeTab} ${mode === "sign-in" ? styles.modeActive : ""}`}
              onClick={() => switchTo("sign-in")}
            >
              {t("account.tabSignIn")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "sign-up"}
              className={`${styles.modeTab} ${mode === "sign-up" ? styles.modeActive : ""}`}
              onClick={() => switchTo("sign-up")}
            >
              {t("account.tabSignUp")}
            </button>
          </div>
          <h1 id="auth-title" className={styles.title}>
            {t(mode === "sign-in" ? "account.signInTitle" : "account.signUpTitle")}
          </h1>
          <p className={styles.lead}>{t(mode === "sign-in" ? "account.signInIntro" : "account.signUpIntro")}</p>
          {sentTo ? <p className={styles.notice} role="status">{t("account.checkEmail", { email: sentTo })}</p> : null}
          <form className={styles.form} method="post" onSubmit={submit} aria-describedby={error ? ids.error : undefined}>
            {mode === "sign-up" ? (
              <div className={styles.label}>
                <label htmlFor={ids.name}>{t("account.nameLabel")}</label>
                <input
                  id={ids.name} className="field" name="name" autoComplete="name" required maxLength={60}
                  value={name} onChange={(e) => setName(e.target.value)} aria-describedby={ids.nameHint} dir="auto"
                />
                <span id={ids.nameHint} className={styles.hint}>{t("account.nameHint")}</span>
              </div>
            ) : null}
            <div className={styles.label}>
              <label htmlFor={ids.email}>{t("account.emailLabel")}</label>
              <input
                id={ids.email} className="field" type="email" name="email" autoComplete="email" required
                inputMode="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className={styles.label}>
              <label htmlFor={ids.password}>{t("account.passwordLabel")}</label>
              <div className={styles.pwWrap}>
                <input
                  id={ids.password} className="field" type={showPw ? "text" : "password"} name="password" required minLength={8} maxLength={128}
                  autoComplete={mode === "sign-in" ? "current-password" : "new-password"} dir="ltr"
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  aria-describedby={mode === "sign-up" ? ids.passwordHint : undefined}
                />
                <button
                  type="button"
                  className={styles.pwToggle}
                  aria-pressed={showPw}
                  onClick={() => setShowPw((v) => !v)}
                >
                  {t(showPw ? "account.hidePassword" : "account.showPassword")}
                </button>
              </div>
              {mode === "sign-up" ? (
                <span id={ids.passwordHint} className={styles.hint}>{t("account.passwordHint")}</span>
              ) : null}
            </div>
            {error ? <p id={ids.error} className={styles.error} role="alert">{error}</p> : null}
            <div className="btn-stack">
              <button type="submit" className="action" disabled={busy || !ready}>
                {busy ? t("account.working") : t(mode === "sign-in" ? "account.signInButton" : "account.signUpButton")}
              </button>
            </div>
          </form>
          <div className="btn-pair">
            <Link className="action-secondary" href="/build">{t("account.buildLink")}</Link>
            <Link className="action-secondary" href="/join">{t("account.joinCodeLink")}</Link>
          </div>
        </section>
      )}
    </AuthFrame>
  );
}
