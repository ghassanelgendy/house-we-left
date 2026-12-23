"use client";

import Link from "next/link";
import { HomeLink } from "@/components/i18n/HomeLink";
import { useCallback, useEffect, useRef, useState } from "react";
import { ListDelete } from "@/components/keep/ListDelete";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import type { HouseSummary } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { forgetTried, hasUntried, syncLocalHouses } from "./syncLocal";
import { useSession } from "@/lib/useSession";
import { AuthFrame } from "./AuthFrame";
import styles from "./auth.module.css";
import { intlTag } from "@/lib/i18n/locales";

type Cloud =
  | { status: "loading" }
  | { status: "ready"; houses: HouseSummary[] }
  | { status: "error" };

/** Houses in this browser; an empty list when the browser keeps none or storage is off. */
async function localHouses(): Promise<HouseSummary[]> {
  try {
    return await getStore("local").listHouses();
  } catch {
    return [];
  }
}

/** The signed-in user's houses, and moving houses from this browser into the account. */
export function HousesPage() {
  const t = useT();
  const { locale } = useLocale();
  const session = useSession();
  const [cloud, setCloud] = useState<Cloud>({ status: "loading" });
  const [local, setLocal] = useState<HouseSummary[]>([]);
  const [moving, setMoving] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);

  const date = useCallback(
    (iso: string) => new Intl.DateTimeFormat(intlTag(locale), { dateStyle: "medium" }).format(new Date(iso)),
    [locale],
  );

  useEffect(() => {
    if (session.status !== "signed-in") return;
    let live = true;
    const cloudPromise = getStore("cloud")
      .listHouses()
      .then((houses) => {
        if (live) setCloud({ status: "ready", houses });
      })
      .catch(() => {
        if (live) setCloud({ status: "error" });
      });
    const localPromise = localHouses().then((mine) => {
      if (live) setLocal(mine);
    });
    void Promise.all([cloudPromise, localPromise]);
    return () => {
      live = false;
    };
  }, [session.status, attempt]);

  const reload = () => {
    setCloud({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  async function bringOver(only?: HouseSummary[]) {
    if (busy.current) return;
    busy.current = true;
    setMoving(true);
    const notes: string[] = [];
    setMessages([t("account.syncing")]);
    const outcomes = await syncLocalHouses(locale, {
      only: only ?? local,
      onProgress: (title) => setMessages([...notes, t("account.moving", { title })]),
    });
    for (const o of outcomes) notes.push(...o.notes);
    setMessages(notes);
    setMoving(false);
    busy.current = false;
    reload();
  }

  // Signed in with houses in this browser: save them to the account without being asked.
  useEffect(() => {
    if (session.status !== "signed-in" || cloud.status === "loading" || moving) return;
    if (hasUntried(local)) void bringOver(local);
    // bringOver only reads state that these dependencies already cover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.status, cloud.status, local, moving]);

  const header = (
    <div className={styles.bar}>
      <HomeLink className="back-chip">{t("account.home")}</HomeLink>
      <div className={styles.barActions}>
        {session.status === "signed-in" ? (
          <button type="button" className="action-ghost" onClick={() => void session.signOut()}>{t("account.signOut")}</button>
        ) : null}
        <LanguageSwitch />
      </div>
    </div>
  );

  if (session.status === "loading") {
    return <AuthFrame>{header}<p role="status">{t("account.housesLoading")}</p></AuthFrame>;
  }

  if (session.status === "unavailable") {
    return (
      <AuthFrame>
        {header}
        <h1 className={`${styles.title} ${styles.titleSentence}`}>{t("account.unavailableTitle")}</h1>
        <p className={styles.lead}>{t("account.unavailableBody")}</p>
        <div className="btn-pair">
          <Link className="action" href="/demo">{t("account.demoLink")}</Link>
          <button type="button" className="action-secondary" onClick={session.refresh}>{t("account.retry")}</button>
        </div>
      </AuthFrame>
    );
  }

  if (session.status === "signed-out") {
    return (
      <AuthFrame>
        {header}
        <h1 className={styles.title}>{t("account.housesTitle")}</h1>
        <p className={styles.lead}>{t("account.signInToSee")}</p>
        <div className="btn-pair">
          <Link className="action" href="/sign-in?next=/houses">{t("account.signInButton")}</Link>
          <Link className="action-secondary" href="/sign-in?mode=sign-up&next=/houses">{t("account.toSignUp")}</Link>
        </div>
      </AuthFrame>
    );
  }

  const who = session.user?.name || session.user?.email || "";
  const count = cloud.status === "ready" ? cloud.houses.length : 0;

  return (
    <AuthFrame>
      {header}
      {who ? (
        <p className={styles.badge} role="status">
          <span className={styles.badgeDot} aria-hidden="true" />
          <bdi>{t("account.signedInAs", { name: who })}</bdi>
        </p>
      ) : null}
      <h1 className={styles.title}>{t("account.housesTitle")}</h1>
      <p className={styles.lead}>{t("account.housesIntro")}</p>
      <div className={`btn-pair ${styles.cta}`}>
        <Link className="action" href="/build">{t("landing.ctaCreate")}</Link>
        <Link className="action-secondary" href="/join">{t("landing.ctaJoin")}</Link>
      </div>

      {cloud.status === "loading" ? <p role="status">{t("account.housesLoading")}</p> : null}
      {cloud.status === "error" ? (
        <div role="alert" className={styles.status}>
          <p>{t("account.housesError")}</p>
          <div className="btn-pair">
            <button type="button" className="action" onClick={reload}>{t("account.retry")}</button>
            <Link className="action-secondary" href="/demo">{t("account.demoLink")}</Link>
          </div>
        </div>
      ) : null}
      {cloud.status === "ready" ? (
        <section className={styles.group} aria-labelledby="cloud-houses">
          <h2 id="cloud-houses" className={styles.label2}>
            {count === 1 ? t("account.cloudLabelOne") : t("account.cloudLabel", { n: count })}
          </h2>
          {count === 0 ? (
            <p>{t("account.housesEmpty")}</p>
          ) : (
            <ul className={styles.list}>
              {cloud.houses.map((h, i) => (
                <li key={h.id} className={styles.item}>
                  <Link href={`/h/${h.id}`} data-edge={i % 2 === 0 ? "lichen" : "amber"}>
                    <span className={styles.itemBody}>
                      <span className={styles.itemTitle} dir="auto">{h.title}</span>
                      <span className={styles.meta}>
                        {h.roomCount === 1 ? t("account.room") : t("account.rooms", { n: h.roomCount })}
                        {" · "}
                        {h.memberCount === 1 ? t("account.person") : t("account.people", { n: h.memberCount })}
                        {" · "}
                        {t("account.changed", { date: date(h.updatedAt) })}
                      </span>
                    </span>
                    <span className={styles.arrow} aria-hidden="true" />
                  </Link>
                  <div className={styles.itemActions}>
                    <ListDelete
                      title={h.title}
                      onDelete={async () => {
                        await getStore("cloud").deleteHouse(h.id);
                        reload();
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <hr className={styles.divider} />

      <section className={styles.device} aria-labelledby="bring-title">
        <h2 id="bring-title" className={styles.deviceTitle}>{t("account.bringTitle")}</h2>
        {local.length === 0 ? (
          <p className={styles.deviceCopy}>{t("account.bringNone")}</p>
        ) : (
          <>
            <p className={styles.deviceCopy}>{t("account.bringIntro")}</p>
            <ul className={styles.deviceList}>
              {local.map((h) => (
                <li key={h.id} dir="auto">{h.title}</li>
              ))}
            </ul>
            <button
              type="button"
              className="action-secondary btn-block"
              onClick={() => { forgetTried(); void bringOver(); }}
              disabled={moving}
            >
              {moving ? t("account.working") : t("account.retry")}
            </button>
          </>
        )}
        {messages.length > 0 ? (
          <div role="status" className={styles.status}>
            {messages.map((m, i) => <p key={i}>{m}</p>)}
          </div>
        ) : null}
      </section>
    </AuthFrame>
  );
}
