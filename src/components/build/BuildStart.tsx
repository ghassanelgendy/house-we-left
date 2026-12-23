"use client";

import Link from "next/link";
import { HomeLink } from "@/components/i18n/HomeLink";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { DescribeForm } from "@/components/describe/DescribeForm";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import { Wizard } from "@/components/wizard/Wizard";
import { planFromGraph } from "@/lib/plan/fromGraph";
import type { HouseSummary, Plan, PlanVersion, RoomGraph } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { MAX_TITLE, listUnreadable } from "@/lib/store/localStore";
import { nameFromAccount, rememberName, rememberedName } from "@/lib/personName";
import { useSession } from "@/lib/useSession";
import { syncLocalHouses } from "@/components/auth/syncLocal";
import { keepHints } from "./EditTab";
import { ListDelete } from "@/components/keep/ListDelete";
import { StageEmpty } from "./StageEmpty";
import styles from "./BuildStart.module.css";
import { intlTag } from "@/lib/i18n/locales";

const MAX_OWNER_NAME = 60;

type Saved =
  | { status: "loading" }
  | { status: "off" }
  | {
      status: "ready";
      houses: HouseSummary[];
      /** Ids in the list whose saved data is damaged. */
      unreadable: string[];
      /** The plan of the house changed last, drawn on the stage. */
      last: { title: string; plan: Plan } | null;
    };

type Phase = "list" | "form" | "wizard" | "describe" | "creating" | "failed";
/** Where the names form leads: the wizard, or a description in the person's own words. */
type Way = "wizard" | "describe";

function roomsKey(count: number): string {
  if (count === 1) return "build.rooms1";
  if (count === 2) return "build.rooms2";
  return count <= 10 ? "build.roomsFew" : "build.roomsMany";
}

/** What is in this browser right now; never throws. */
async function readSaved(): Promise<Saved> {
  try {
    const store = getStore("local");
    const houses = [...(await store.listHouses())].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const unreadable = listUnreadable(window.localStorage);
    let last: { title: string; plan: Plan } | null = null;
    const newest = houses[0];
    if (newest) {
      const house = await store.getHouse(newest.id).catch(() => null);
      const plan = house?.versions[0]?.plan;
      if (house && plan && plan.rooms.length > 0) last = { title: house.title, plan };
    }
    return { status: "ready", houses, unreadable, last };
  } catch {
    return { status: "off" };
  }
}

/**
 * Offers "Describe your house" when describing is switched on. Signed-in
 * visitors can start right away; signed-out visitors still see the option
 * with a link to sign in (/api/describe answers accounts only).
 */
function DescribeChoice({ onStart }: { onStart: () => void }) {
  const { status } = useSession();
  const t = useT();
  if (status === "signed-in") {
    return (
      <div className={styles.choice}>
        <button type="button" className="text-button" onClick={onStart}>
          {t("build.describeOr")}
        </button>
        <p className={styles.meta}>{t("build.describeOrNote")}</p>
      </div>
    );
  }
  return (
    <div className={styles.choice}>
      <p className={styles.strong}>{t("build.describeOr")}</p>
      <p className={styles.meta}>{t("build.describeOrNote")}</p>
      {status !== "loading" ? (
        <Link className="text-button" href="/sign-in?next=/build">
          {t("build.shareLocalLink")}
        </Link>
      ) : null}
    </div>
  );
}

export interface BuildStartProps {
  /** The server's DESCRIBE_ENABLED switch; the offer also needs a signed-in visitor. */
  describeEnabled?: boolean;
}

/** The build screen: houses already in this browser, and the ways to start a new one. */
export function BuildStart({ describeEnabled = false }: BuildStartProps) {
  const t = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const session = useSession();
  /** Signed in: the house is made in the account (so it can be shared) and the name is not asked again. */
  const accountName = session.status === "signed-in" ? nameFromAccount(session.user) : null;
  const signedIn = session.status === "signed-in";
  const [syncNotes, setSyncNotes] = useState<string[]>([]);
  const [saved, setSaved] = useState<Saved>({ status: "loading" });
  const [phase, setPhase] = useState<Phase>("list");
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState(() => (typeof window === "undefined" ? "" : rememberedName()));
  const [missing, setMissing] = useState<"title" | "owner" | null>(null);
  const [way, setWay] = useState<Way>("wizard");
  const graph = useRef<{ graph: RoomGraph; source: PlanVersion["source"] } | null>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const ownerField = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const ownerId = useId();
  const titleHintId = useId();
  const ownerHintId = useId();
  const errorId = useId();

  useEffect(() => {
    let live = true;
    void readSaved().then((next) => {
      if (live) setSaved(next);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (phase === "form") titleField.current?.focus();
  }, [phase]);

  // Signed in with houses kept in this browser: save them to the account without asking.
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void syncLocalHouses(locale).then(async (outcomes) => {
      if (outcomes.length === 0) return;
      const moved = outcomes.filter((o) => o.done).map((o) => t("account.syncedNote", { title: o.title }));
      const problems = outcomes.flatMap((o) => (o.done ? [] : o.notes));
      if (live) setSyncNotes([...moved, ...problems]);
      const next = await readSaved();
      if (live) setSaved(next);
    });
    return () => {
      live = false;
    };
    // `t` changes only with the language, which does not change what was moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);

  const remove = async (id: string) => {
    try {
      await getStore("local").deleteHouse(id);
    } catch {
      // Still listed after the reload below, so the button can be tried again.
    }
    setSaved(await readSaved());
  };

  const submitNames = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim() === "") {
      setMissing("title");
      titleField.current?.focus();
    } else if (!accountName && owner.trim() === "") {
      setMissing("owner");
      ownerField.current?.focus();
    } else {
      setMissing(null);
      setPhase(way);
    }
  };

  const startWith = (next: Way) => {
    setWay(next);
    setPhase("form");
  };

  /** The wizard and a description end the same way: the graph placed, the house saved, the editor opened. */
  const create = useCallback(async (g: RoomGraph, source: PlanVersion["source"]) => {
    graph.current = { graph: g, source };
    setPhase("creating");
    try {
      const { plan, hints } = planFromGraph(g);
      const ownerName = accountName ?? owner.trim();
      const input = { title: title.trim(), locale, ownerName, plan, source };
      if (!accountName) rememberName(ownerName);
      if (accountName) {
        try {
          // Made in the account straight away: it is saved everywhere and can be shared at once.
          const house = await getStore("cloud").createHouse(input);
          keepHints(house.id, hints);
          router.push(`/h/${house.id}`);
          return;
        } catch {
          // No connection to the account: keep it here; it is saved to the account on the next visit.
        }
      }
      const house = await getStore("local").createHouse(input);
      keepHints(house.id, hints);
      // The wizard may be scrolled down; the drawing opens from its top.
      window.scrollTo(0, 0);
      router.push(`/build/${house.id}`);
    } catch {
      setPhase("failed");
    }
  }, [title, owner, accountName, locale, router]);

  const sessionStatus = session.status;
  const bar = (
    <div className={styles.bar}>
      <HomeLink className="back-chip">{t("common.home")}</HomeLink>
      <div className={styles.barActions}>
        <Link className="action-ghost" href={sessionStatus === "signed-in" ? "/houses" : "/sign-in"}>
          {sessionStatus === "signed-in" ? t("account.housesTitle") : t("landing.ctaLogin")}
        </Link>
        <LanguageSwitch />
      </div>
    </div>
  );

  if (phase === "wizard") {
    return (
      <main>
        <Wizard onDone={(g) => void create(g, "wizard")} locale={locale}>
          <header className={styles.wizardHead}>
            {bar}
            <h1 className={styles.houseName}><bdi>{title.trim()}</bdi></h1>
          </header>
        </Wizard>
      </main>
    );
  }

  const dates = new Intl.DateTimeFormat(intlTag(locale), { dateStyle: "medium" });
  const last = saved.status === "ready" ? saved.last : null;

  return (
    <main className="split">
      <div className="split-stage">
        {last ? (
          <figure className={styles.last}>
            <PlanView plan={last.plan} locale={locale} />
            <figcaption className={styles.caption} dir="auto">{t("build.stageLast", { title: last.title })}</figcaption>
          </figure>
        ) : saved.status === "loading" ? null : (
          <StageEmpty text={t("build.stageEmpty")} locale={locale} />
        )}
      </div>

      <div className={`split-column ${styles.column}`}>
        {bar}

        {phase === "list" ? (
          <>
            <h1 className={styles.heading}>{t("build.heading")}</h1>
            <p>{t("build.lead")}</p>
            {syncNotes.length > 0 ? (
              <div role="status">{syncNotes.map((n, i) => <p key={i} className={styles.meta}>{n}</p>)}</div>
            ) : null}
            {saved.status === "off" ? (
              <p role="alert" className={styles.strong}>{t("build.storageOff")}</p>
            ) : (
              <button type="button" className="action" onClick={() => startWith("wizard")}>{t("build.start")}</button>
            )}
            {describeEnabled && saved.status !== "off" ? (
              <DescribeChoice onStart={() => startWith("describe")} />
            ) : null}
            <Link className="text-button" href="/join">{t("landing.footJoinCode")}</Link>

            {saved.status === "ready" && saved.houses.length + saved.unreadable.length > 0 ? (
              <section className={styles.saved} aria-labelledby="saved-houses">
                <h2 id="saved-houses" className={styles.sub}>{t("build.savedTitle")}</h2>
                <ul className={styles.list}>
                  {saved.houses.map((h) => (
                    <li key={h.id} className={styles.item}>
                      <Link className={styles.houseLink} href={`/build/${h.id}`} dir="auto">{h.title}</Link>
                      <span className={styles.meta}>
                        {t(roomsKey(h.roomCount), { count: h.roomCount })}
                        {", "}
                        {t("build.changed", { date: dates.format(new Date(h.updatedAt)) })}
                      </span>
                      <ListDelete
                        title={h.title}
                        onDelete={async () => {
                          await getStore("local").deleteHouse(h.id);
                          setSaved(await readSaved());
                        }}
                      />
                    </li>
                  ))}
                  {saved.unreadable.map((id) => (
                    <li key={id} className={styles.item}>
                      <span>{t("build.unreadable")}</span>
                      <button type="button" className={`text-button ${styles.remove}`} onClick={() => void remove(id)}>
                        {t("build.remove")}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : null}

        {phase === "form" ? (
          <form className={styles.form} onSubmit={submitNames} noValidate>
            <h1 className={styles.heading}>{t("build.formTitle")}</h1>
            <div className={styles.row}>
              <label htmlFor={titleId}>{t("build.houseName")}</label>
              <input
                ref={titleField}
                id={titleId}
                className="field"
                type="text"
                dir="auto"
                autoComplete="off"
                enterKeyHint="next"
                maxLength={MAX_TITLE}
                value={title}
                aria-invalid={missing === "title" ? true : undefined}
                aria-describedby={missing === "title" ? `${errorId} ${titleHintId}` : titleHintId}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setMissing(null);
                }}
              />
              {missing === "title" ? <p id={errorId} role="alert" className={styles.strong}>{t("build.houseNameMissing")}</p> : null}
              <p id={titleHintId} className={styles.meta}>{t("build.houseNameHint")}</p>
            </div>
            {accountName ? (
              <p className={styles.meta}>{t("account.signedInAs", { name: accountName })}</p>
            ) : (
            <div className={styles.row}>
              <label htmlFor={ownerId}>{t("build.ownerName")}</label>
              <input
                ref={ownerField}
                id={ownerId}
                className="field"
                type="text"
                dir="auto"
                autoComplete="given-name"
                enterKeyHint="go"
                maxLength={MAX_OWNER_NAME}
                value={owner}
                aria-invalid={missing === "owner" ? true : undefined}
                aria-describedby={missing === "owner" ? `${errorId} ${ownerHintId}` : ownerHintId}
                onChange={(e) => {
                  setOwner(e.target.value);
                  setMissing(null);
                }}
              />
              {missing === "owner" ? <p id={errorId} role="alert" className={styles.strong}>{t("build.ownerNameMissing")}</p> : null}
              <p id={ownerHintId} className={styles.meta}>{t("build.ownerNameHint")}</p>
            </div>
            )}
            <div className={styles.buttons}>
              <button type="submit" className="action">{t(way === "describe" ? "build.beginDescribe" : "build.begin")}</button>
              <button type="button" className="text-button" onClick={() => setPhase("list")}>{t("build.cancel")}</button>
            </div>
          </form>
        ) : null}

        {phase === "describe" ? (
          <>
            <h1 className={styles.houseName}><bdi>{title.trim()}</bdi></h1>
            <DescribeForm locale={locale} enabled onGraph={(g) => void create(g, "ai")} />
            <div className={styles.buttons}>
              <button type="button" className="text-button" onClick={() => setPhase("wizard")}>
                {t("build.describeInstead")}
              </button>
              <button type="button" className="text-button" onClick={() => setPhase("list")}>{t("build.cancel")}</button>
            </div>
          </>
        ) : null}

        {phase === "creating" ? <h1 className={styles.heading} role="status">{t("build.creating")}</h1> : null}

        {phase === "failed" ? (
          <>
            <h1 className={styles.heading}>{t("build.errorTitle")}</h1>
            <p role="alert">{t("build.createFailed")}</p>
            <button
              type="button"
              className="action"
              onClick={() => (graph.current ? void create(graph.current.graph, graph.current.source) : setPhase("form"))}
            >
              {t("build.tryAgain")}
            </button>
          </>
        ) : null}
      </div>
    </main>
  );
}
