"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { HouseScreen } from "@/components/house/HouseScreen";
import type { HouseProblem, HouseTab } from "@/components/house/HouseScreen";
import { ShareTab } from "@/components/house/ShareTab";
import { syncLocalHouses } from "@/components/auth/syncLocal";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import type { House } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { useSession } from "@/lib/useSession";
import { EditTab } from "./EditTab";
import { HouseTitle } from "./HouseTitle";
import { useAutosave } from "./useAutosave";
import styles from "./LocalHouse.module.css";

export { unplacedKey } from "./EditTab";
export type { UnplacedHint } from "./EditTab";

export interface LocalHouseProps { houseId: string }

/**
 * A house kept in this browser: the shared house screen (Walk, Layers) with
 * an Edit tab, a Share tab that explains how to move it into an account, a
 * title edited in place and the autosave status.
 */
export function LocalHouse({ houseId }: LocalHouseProps) {
  const t = useT();
  const router = useRouter();
  const { locale } = useLocale();
  const session = useSession();
  const saver = useAutosave();
  const { status, retry, reportTitle } = saver;
  /** Signed in: this house is being saved to the account (and opened from there). */
  const [moving, setMoving] = useState(false);
  const localeRef = useRef(locale);
  useEffect(() => {
    localeRef.current = locale;
  });
  const flushRef = useRef(saver.flush);
  useEffect(() => {
    flushRef.current = saver.flush;
  });

  // Signed in with a house kept only in this browser: save it to the account without asking, then open it from there.
  const signedIn = session.status === "signed-in";
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void (async () => {
      const house = await getStore("local").getHouse(houseId).catch(() => null);
      if (!house || !live) return;
      // Nothing can be changed here while it moves: edits made after the copy would be lost.
      setMoving(true);
      await flushRef.current();
      const [outcome] = await syncLocalHouses(localeRef.current, { only: [{ id: houseId, title: house.title }] });
      if (outcome?.done && outcome.cloudId) {
        router.replace(`/h/${outcome.cloudId}`);
        return;
      }
      // Not moved (offline, or another screen is already moving it): carry on here; it moves on a later visit.
      if (live) setMoving(false);
    })();
    return () => {
      live = false;
    };
  }, [signedIn, houseId, router]);

  const removeCorrupt = async () => {
    try {
      await getStore("local").deleteHouse(houseId);
    } catch {
      // The list screen offers the same button again if this did not work.
    }
    router.push("/build");
  };

  const renderProblem = (problem: HouseProblem): ReactNode => (
    <div className={styles.plain}>
      <div className={styles.bar}>
        <Link className="text-button" href="/build">{t("build.allHouses")}</Link>
        <LanguageSwitch />
      </div>
      {problem === "missing" ? (
        <>
          <h1 className={styles.heading}>{t("build.notFoundTitle")}</h1>
          <p>{t("build.notFoundBody")}</p>
          <Link className="action" href="/build">{t("build.notFoundLink")}</Link>
        </>
      ) : problem === "corrupt" ? (
        <>
          <h1 className={styles.heading}>{t("build.corruptTitle")}</h1>
          <p>{t("build.corruptBody")}</p>
          <div className={styles.buttons}>
            <button type="button" className="action" onClick={() => void removeCorrupt()}>{t("build.removeIt")}</button>
            <Link className="text-button" href="/build">{t("build.backToList")}</Link>
          </div>
        </>
      ) : (
        <>
          <h1 className={styles.heading}>{t("build.errorTitle")}</h1>
          <p>{t("build.storageOff")}</p>
          <Link className="action" href="/build">{t("build.backToList")}</Link>
        </>
      )}
    </div>
  );

  const note = (
    <p className={styles.note}>
      {t("build.deviceOnly")}{" "}
      <SaveState status={status} onRetry={retry} />
    </p>
  );

  const tabs: HouseTab[] = [
    {
      id: "edit",
      label: "common.tabEdit",
      render: (ctx) => <EditTab key={ctx.house.id} {...ctx} saver={saver} />,
    },
    {
      id: "share",
      label: "common.tabShare",
      render: (ctx) => <ShareTab {...ctx} />,
    },
  ];

  if (moving) {
    return (
      <div className={styles.plain}>
        <h1 className={styles.heading} role="status">{t("account.syncing")}</h1>
      </div>
    );
  }

  return (
    <HouseScreen
      houseId={houseId}
      mode="local"
      back={{ href: "/build", label: t("build.allHouses") }}
      extraTabs={tabs}
      adopt={async (store, id, plan) => { saver.change(store, id, plan); await saver.flush(); }}
      // A house with no memories yet is still being drawn, so it opens in the editor.
      initialTab={(house: House) => (house.pins.length === 0 ? "edit" : "walk")}
      renderTitle={(ctx) => (
        <HouseTitle
          key={ctx.house.id}
          house={ctx.house}
          store={ctx.store}
          onRenamed={ctx.reload}
          reportStatus={reportTitle}
        />
      )}
      note={note}
      renderProblem={renderProblem}
    />
  );
}

/** "Saved", "Saving…", or a button to try a failed save again. */
export function SaveState({ status, onRetry, detail }: {
  status: ReturnType<typeof useAutosave>["status"];
  onRetry: () => void;
  /** Why the save failed, in the reader's language; shown in the floating message. */
  detail?: string | null;
}) {
  const t = useT();
  // The line in the page is always one short word, so a failure never pushes anything down;
  // the sentence and the retry button float over the page instead.
  return (
    <>
      <span role="status" className={styles.saveState} data-save={status}>
        {t(status === "error" ? "build.notSaved" : status === "saving" ? "build.saving" : "build.saved")}
      </span>
      {status === "error" ? (
        <div role="alert" className={styles.toast}>
          <span className={styles.toastText}>
            {t("build.saveError")}
            {detail ? <> · {detail}</> : null}
          </span>
          <button type="button" className={`action ${styles.toastButton}`} onClick={onRetry}>
            {t("build.tryAgain")}
          </button>
        </div>
      ) : null}
    </>
  );
}
