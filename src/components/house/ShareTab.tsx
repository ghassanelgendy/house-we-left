"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { MemberList } from "@/components/members/MemberList";
import { PlanView } from "@/components/plan/PlanView";
import { LayeredDiagramButton } from "@/components/keep/LayeredDiagramButton";
import { InvitePanel } from "@/components/share/InvitePanel";
import type { HouseContext } from "./HouseScreen";
import { useNames } from "./names";
import type { PanelProps } from "./names";
import styles from "./HouseScreen.module.css";

export interface ShareTabProps extends HouseContext {
  header: ReactNode;
  panel: PanelProps;
}

/**
 * The Share tab. In an account, for the owner: invite links (make, copy, QR,
 * switch off) and the people in the house. A house kept in this browser
 * cannot be shared yet, so the tab says how to move it into an account.
 */
export function ShareTab({ house, store, locale, memberId, reload, header, panel }: ShareTabProps) {
  const t = useT();
  const names = useNames(house, locale);
  const me = house.members.find((m) => m.id === memberId);
  const shown = house.versions.find((v) => v.memberId === memberId) ?? house.versions[0];

  return (
    <div className="split">
      <div className="split-stage">
        {shown ? <PlanView plan={shown.plan} locale={locale} roomLabel={names.room} /> : null}
      </div>
      <div className="split-column">
        {header}
        <div {...panel} className={styles.share}>
          {store.mode === "cloud" ? (
            <>
              {me?.role === "owner" ? <InvitePanel houseId={house.id} locale={locale} memberCount={house.members.length} /> : null}
              <MemberList
                house={house}
                locale={locale}
                memberId={memberId}
                canRemove={me?.role === "owner"}
                onChanged={reload}
              />
            </>
          ) : (
            <section className={styles.problem} aria-labelledby="share-local">
              <h2 id="share-local" className={styles.subheading}>{t("build.shareLocal")}</h2>
              <p>{t("build.shareLocalBody")}</p>
              <div className="btn-stack">
                <LayeredDiagramButton house={house} variant="secondary" />
                <Link className="action" href="/sign-in?next=/houses">{t("build.shareLocalLink")}</Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
