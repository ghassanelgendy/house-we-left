"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useNames } from "@/components/house/names";
import type { Localize, PanelProps } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import type { House, Locale } from "@/lib/plan/types";
import type { HouseStore } from "@/lib/store/types";
import { printHref, printedVersion, validShareUrl } from "./bundle";
import { DeleteHouse } from "./DeleteHouse";
import { ExportButton } from "./ExportButton";
import { LayeredDiagramButton } from "./LayeredDiagramButton";
import styles from "./keep.module.css";

export interface KeepPanelProps {
  house: House;
  store: HouseStore;
  locale: Locale;
  memberId: string | null;
  localize?: Localize;
  /** Title and tabs, at the top of the reading column. */
  header: ReactNode;
  panel: PanelProps;
}

/**
 * The Keep tab: print the plan, download everything, delete the house.
 * A read-only house (the demo) gets the first two only; deleting is for the
 * person who made the house.
 */
export function KeepPanel({ house, store, locale, memberId, localize, header, panel }: KeepPanelProps) {
  const t = useT();
  const names = useNames(house, locale, localize);
  const shareId = useId();
  const versionId = useId();
  const [share, setShare] = useState("");
  const [selectedMember, setSelectedMember] = useState<string | null>(null);
  const version = printedVersion(house, selectedMember ?? memberId);
  const me = house.members.find((m) => m.id === memberId);
  // The store says who the visitor is: in this browser always the owner, in an account the owner or a relative.
  const canDelete = !store.readOnly && me?.role === "owner";
  // Only a house in an account has invite links to print; a question of where it lives, not of rights.
  const askForShare = store.mode === "cloud" && me?.role === "owner";
  const goodShare = askForShare && typeof window !== "undefined" ? validShareUrl(share, window.location.origin) : null;

  return (
    <div className="split">
      <div className={`split-stage ${styles.stage}`}>
        {version ? (
          <PlanView plan={version.plan} locale={locale} roomLabel={names.room} />
        ) : null}
      </div>

      <div className="split-column">
        {header}
        <div className={styles.panel} {...panel}>
          <p className={styles.lead}>{t("keep.intro")}</p>

          <section className={styles.block} aria-labelledby="keep-print">
            <h2 id="keep-print" className={styles.heading}>{t("keep.printTitle")}</h2>
            <p>{t("keep.printBody")}</p>
            {house.versions.length > 1 ? (
              <div className={styles.field}>
                <label htmlFor={versionId}>{t("keep.versionLabel")}</label>
                <select
                  id={versionId}
                  className="field"
                  value={version?.memberId ?? ""}
                  onChange={(e) => setSelectedMember(e.target.value)}
                >
                  {house.versions.map((v) => (
                    <option key={v.id} value={v.memberId}>
                      {names.member(v.memberId)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            {askForShare ? (
              <div className={styles.field}>
                <label htmlFor={shareId}>{t("keep.shareLabel")}</label>
                <input
                  id={shareId}
                  className="field"
                  type="url"
                  dir="ltr"
                  inputMode="url"
                  autoComplete="off"
                  value={share}
                  onChange={(e) => setShare(e.target.value)}
                  aria-describedby={`${shareId}-hint`}
                />
                <p id={`${shareId}-hint`} className={styles.status}>
                  {share.trim() !== "" && !goodShare ? t("keep.shareInvalid") : t("keep.shareHint")}
                </p>
              </div>
            ) : null}
            {/* A plain link: "Download everything" is the tab's one filled action. */}
            <Link className="action-secondary btn-block" href={printHref(house, store.mode, version?.memberId, goodShare ?? undefined)}>
              {t("keep.printLink")}
            </Link>
          </section>

          <section className={styles.block} aria-labelledby="keep-layered">
            <h2 id="keep-layered" className={styles.heading}>{t("keep.layeredTitle")}</h2>
            <p>{t("keep.layeredBody")}</p>
            <LayeredDiagramButton house={house} variant="secondary" />
          </section>

          <section className={styles.block} aria-labelledby="keep-download">
            <h2 id="keep-download" className={styles.heading}>{t("keep.downloadTitle")}</h2>
            <p>{t("keep.downloadBody")}</p>
            <ExportButton house={house} store={store} />
          </section>

          {canDelete ? (
            <section className={styles.block} aria-labelledby="keep-delete">
              <h2 id="keep-delete" className={styles.heading}>{t("keep.deleteTitle")}</h2>
              <DeleteHouse house={house} store={store} />
            </section>
          ) : null}

          <p>
            <Link className="text-button" href="/privacy">{t("keep.privacyLink")}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
