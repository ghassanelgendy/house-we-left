"use client";

import { EditTab } from "@/components/build/EditTab";
import { HouseTitle } from "@/components/build/HouseTitle";
import { SaveState } from "@/components/build/LocalHouse";
import { useAutosave } from "@/components/build/useAutosave";
import { useLocale, useT } from "@/components/i18n/LocaleProvider";
import { errorText } from "@/lib/i18n";
import type { House } from "@/lib/plan/types";
import { HouseScreen } from "./HouseScreen";
import type { HouseContext, HouseTab } from "./HouseScreen";
import { ShareTab } from "./ShareTab";

const isOwner = ({ house, memberId }: HouseContext) =>
  house.members.some((m) => m.id === memberId && m.role === "owner");

/**
 * A house saved in an account, for its owner or a relative who joined by
 * link: Walk, Layers, Edit (each person's own version), Share (owner only)
 * and Keep. It is read again every 30 seconds while visible, so the
 * family's new versions and memories appear without a refresh.
 */
export function CloudHouse({ houseId, describeEnabled = false }: {
  houseId: string;
  /** The server's DESCRIBE_ENABLED switch, for "Describe it in your own words" in "Start my version". */
  describeEnabled?: boolean;
}) {
  const t = useT();
  const { locale } = useLocale();
  const saver = useAutosave();
  const { status, reason, retry, reportTitle, isPending, touched } = saver;

  const tabs: HouseTab[] = [
    {
      id: "edit",
      label: "common.tabEdit",
      visible: ({ store, memberId }) => !store.readOnly && memberId !== null,
      render: (ctx) => <EditTab key={ctx.house.id} {...ctx} saver={saver} describeEnabled={describeEnabled} />,
    },
    {
      id: "share",
      label: "common.tabShare",
      visible: isOwner,
      render: (ctx) => <ShareTab {...ctx} />,
    },
  ];

  const note = (ctx: HouseContext) => (
    <>
      {touched ? (
        <p>
          <SaveState
            status={status}
            onRetry={retry}
            detail={status === "error" && reason && reason !== "unavailable" ? errorText(locale, reason) : null}
          />
        </p>
      ) : null}
      {isOwner(ctx) ? (
        <button type="button" className="action-secondary" onClick={() => ctx.openTab("share")}>
          {t("build.invite")}
        </button>
      ) : null}
    </>
  );

  /** `?tab=share` and the like open that tab; a house nobody has added to yet opens in the editor. */
  const firstTab = (house: House) => {
    const asked = new URLSearchParams(window.location.search).get("tab");
    if (asked && ["walk", "layers", "edit", "share", "keep"].includes(asked)) return asked;
    return house.pins.length === 0 && house.members.length === 1 ? "edit" : "walk";
  };

  return (
    <HouseScreen
      houseId={houseId}
      mode="cloud"
      back={(ctx) => (isOwner(ctx)
        ? { href: "/houses", label: t("account.housesTitle") }
        : { href: "/", label: t("common.home") })}
      extraTabs={tabs}
      initialTab={firstTab}
      adopt={async (store, id, plan) => { saver.change(store, id, plan); await saver.flush(); }}
      renderTitle={(ctx) => (isOwner(ctx) ? (
        <HouseTitle
          key={ctx.house.id}
          house={ctx.house}
          store={ctx.store}
          onRenamed={ctx.reload}
          reportStatus={reportTitle}
        />
      ) : null)}
      note={note}
      poll
      pollPaused={isPending}
    />
  );
}
