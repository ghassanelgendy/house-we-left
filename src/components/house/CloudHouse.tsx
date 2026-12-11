"use client";

import { useState } from "react";
import { EditTab } from "@/components/build/EditTab";
import { HouseTitle } from "@/components/build/HouseTitle";
import { SaveState } from "@/components/build/LocalHouse";
import { useAutosave } from "@/components/build/useAutosave";
import { useLocale, useT } from "@/components/i18n/LocaleProvider";
import { errorText } from "@/lib/i18n";
import { HouseScreen } from "./HouseScreen";
import type { HouseContext, HouseTab } from "./HouseScreen";
import { ShareTab } from "./ShareTab";
import styles from "./HouseScreen.module.css";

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
  const { status, reason, setStatus, flush, isPending } = saver;
  /** The save status shows once this visitor has changed something. */
  const [touched, setTouched] = useState(false);
  if (status !== "saved" && !touched) setTouched(true);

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

  const note = touched ? (
    <p>
      <SaveState status={status} onRetry={() => void flush()} />
      {status === "error" && reason && reason !== "unavailable" ? (
        <span className={styles.saveReason}> {errorText(locale, reason)}</span>
      ) : null}
    </p>
  ) : null;

  return (
    <HouseScreen
      houseId={houseId}
      mode="cloud"
      back={(ctx) => (isOwner(ctx)
        ? { href: "/houses", label: t("account.housesTitle") }
        : { href: "/", label: t("common.home") })}
      extraTabs={tabs}
      renderTitle={(ctx) => (isOwner(ctx) ? (
        <HouseTitle
          key={ctx.house.id}
          house={ctx.house}
          store={ctx.store}
          onRenamed={ctx.reload}
          setStatus={(s) => setStatus(s === "saved" && isPending() ? "saving" : s)}
        />
      ) : null)}
      note={note}
      poll
      pollPaused={isPending}
    />
  );
}
