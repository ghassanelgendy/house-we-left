"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ListDelete } from "@/components/keep/ListDelete";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import type { HouseSummary } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { cloudPinId, moveToCloud, newMoveState, verifyMove } from "@/lib/store/moveToCloud";
import type { MoveState } from "@/lib/store/moveToCloud";
import { errorText } from "@/lib/i18n";
import { UPLOAD_TIMEOUT_MS, errorReason } from "@/lib/store/cloudStore";
import { StoreError } from "@/lib/store/types";
import { useSession } from "@/lib/useSession";
import { AuthFrame } from "./AuthFrame";
import styles from "./auth.module.css";

type Cloud =
  | { status: "loading" }
  | { status: "ready"; houses: HouseSummary[] }
  | { status: "error" };

const MOVE_KEY = (id: string) => `hwl.move.${id}`;

function readMoveState(id: string): MoveState {
  try {
    const raw = window.localStorage.getItem(MOVE_KEY(id));
    if (raw) {
      const parsed = JSON.parse(raw) as MoveState;
      if (parsed.houseId === id && Array.isArray(parsed.pinsDone)) return parsed;
    }
  } catch { /* a damaged state starts again; every step is "insert if absent" */ }
  return newMoveState(id);
}

function writeMoveState(state: MoveState | null, id: string): void {
  try {
    if (state) window.localStorage.setItem(MOVE_KEY(id), JSON.stringify(state));
    else window.localStorage.removeItem(MOVE_KEY(id));
  } catch { /* storage off: the move still works, it just cannot resume */ }
}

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
  // Houses already tried this visit, so a house that fails is not retried in a loop: the button tries again.
  const tried = useRef<Set<string>>(new Set());
  const busy = useRef(false);

  const date = useCallback(
    (iso: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium" }).format(new Date(iso)),
    [locale],
  );

  useEffect(() => {
    if (session.status !== "signed-in") return;
    let live = true;
    (async () => {
      try {
        const houses = await getStore("cloud").listHouses();
        if (live) setCloud({ status: "ready", houses });
      } catch {
        if (live) setCloud({ status: "error" });
      }
      const mine = await localHouses();
      if (live) setLocal(mine);
    })();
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
    const store = getStore("local");
    for (const summary of only ?? local) {
      tried.current.add(summary.id);
      setMessages([...notes, t("account.moving", { title: summary.title })]);
      try {
        const house = await store.getHouse(summary.id);
        if (!house) continue;
        // Null only when the file is confirmed gone; any other failure (storage
        // offline or blocked, a stalled read) throws, so this house is kept.
        const readMedia = async (houseId: string, key: string): Promise<Blob | null> => {
          let url: string;
          try {
            url = await store.mediaUrl(houseId, key);
          } catch (e) {
            if (e instanceof StoreError && e.code === "not_found") return null;
            throw e;
          }
          try {
            const response = await fetch(url, { signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) });
            if (!response.ok) throw new Error(`status ${response.status}`);
            return await response.blob();
          } catch {
            throw new StoreError("offline", "A photo or recording in this browser could not be read.");
          }
        };
        const state = readMoveState(house.id);
        let result: Awaited<ReturnType<typeof moveToCloud>>;
        try {
          result = await moveToCloud(house, { fetch: (url, init) => fetch(url, init), readMedia }, state);
        } finally {
          writeMoveState(state, house.id);
        }
        // Every pin that was moved must be in the account, by id; and none may have been left out.
        const moved = house.pins.filter((p) => !result.notMoved.includes(p.id)).map((p) => cloudPinId(state, p.id));
        const check = await verifyMove(result.cloudId, moved, { fetch: (url, init) => fetch(url, init) });
        const left = result.notMoved.length + check.missing.length;
        if (check.readBack && left === 0 && result.fileRefused.length > 0) {
          // The server would not take some files, which are still here: keep this copy so they are not lost.
          notes.push(t("account.moveFilesKept", { title: summary.title, n: result.fileRefused.length }));
        } else if (check.readBack && left === 0) {
          let removed = true;
          try {
            await store.deleteHouse(house.id);
          } catch {
            // The house is in the account; only the clean-up here failed. Say so, not "not saved".
            removed = false;
          }
          if (removed) writeMoveState(null, house.id);
          notes.push(t(removed ? "account.moved" : "account.movedNotRemoved", { title: summary.title }));
          if (result.textOnly.length > 0) {
            notes.push(t("account.movedTextOnly", { title: summary.title, n: result.textOnly.length }));
          }
        } else if (check.readBack) {
          notes.push(t("account.moveSome", { title: summary.title, n: left }));
        } else {
          notes.push(t("account.moveKept", { title: summary.title }));
        }
      } catch (e) {
        // The reader's own sentence for the API's code; never the server's English.
        const reason = errorText(locale, errorReason(e));
        notes.push(t("account.moveFailed", { title: summary.title, reason }));
      }
    }
    setMessages(notes);
    setMoving(false);
    busy.current = false;
    reload();
  }

  // Signed in with houses in this browser: save them to the account without being asked.
  useEffect(() => {
    if (session.status !== "signed-in" || cloud.status === "loading" || moving) return;
    const fresh = local.filter((h) => !tried.current.has(h.id));
    if (fresh.length > 0) void bringOver(fresh);
    // bringOver only reads state that these dependencies already cover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.status, cloud.status, local, moving]);

  const header = (
    <div className={styles.bar}>
      <Link className="back-chip" href="/">{t("account.home")}</Link>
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
              onClick={() => { tried.current.clear(); void bringOver(); }}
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
