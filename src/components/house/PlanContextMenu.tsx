"use client";

import { createPortal } from "react-dom";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { requestChat } from "@/components/build/chatBus";
import { useNames } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { useRoomMenu } from "@/components/editor/useRoomMenu";
import { adoptChoices } from "@/lib/plan/adopt";
import type { House, Locale, Plan } from "@/lib/plan/types";
import type { HouseStore } from "@/lib/store/types";
import styles from "./PlanContextMenu.module.css";


/**
 * The menu for any room drawn on the house screen (Walk, Layers, the start of
 * a version): right-click, or press and hold on a phone. The editor and the
 * "see others' rooms" view have their own, richer menus and are left alone.
 * Over anything that is not a room the browser's own menu stays.
 */
export function PlanContextMenu({ house, store, locale, memberId, canEdit, onOpenMemories, onEdit, onAdopt }: {
  house: House;
  store: HouseStore;
  locale: Locale;
  memberId: string | null;
  canEdit: boolean;
  /** Saves my version with a room taken from a relative; absent when this visitor cannot edit. */
  onAdopt?: (plan: Plan) => Promise<void>;
  onOpenMemories: (roomKey: string) => void;
  onEdit: () => void;
}) {
  const t = useT();
  const names = useNames(house, locale);
  const body = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    body.current = document.body;
  }, []);
  const roomAt = useCallback((x: number, y: number): string | null => {
    const hit = document.elementFromPoint(x, y)?.closest("[data-room-key]");
    return hit?.getAttribute("data-room-key") ?? null;
  }, []);
  const noop = useCallback(() => undefined, []);
  const { menu, close } = useRoomMenu(body, roomAt, noop, { ignore: "[data-own-menu]", needRoom: true });
  const mine = memberId ? house.versions.find((v) => v.memberId === memberId) : undefined;
  const key = menu?.roomKey ?? null;
  const offers = useMemo(() => {
    if (!onAdopt || !mine || key === null) return [];
    return house.versions
      .filter((v) => v.memberId !== mine.memberId)
      .flatMap((v) => adoptChoices(mine.plan, v.plan, key).map((c) => ({ ...c, memberId: v.memberId })))
      .filter((o) => o.result.ok)
      .slice(0, 4);
  }, [onAdopt, mine, key, house.versions]);
  if (!menu || key === null) return null;
  const name = names.roomByKey(key);
  const chatOk = typeof store.listChat === "function" && house.members.length > 1;
  return createPortal(
    <div
      className={styles.menu}
      data-room-menu
      role="menu"
      aria-label={name}
      style={{
        left: Math.max(8, Math.min(menu.x, window.innerWidth - 268)),
        top: Math.max(8, Math.min(menu.y, window.innerHeight - 240)),
      }}
    >
      <p className={styles.title}><bdi>{name}</bdi></p>
      {chatOk && canEdit ? (
        <button type="button" role="menuitem" onClick={() => { close(); requestChat(key); }}>{t("chat.openAbout", { room: name })}</button>
      ) : (
        <>
          <button type="button" role="menuitem" aria-disabled="true" onClick={() => undefined}>{t("chat.open")}</button>
          <p className={styles.why}>{t(typeof store.listChat === "function" ? "chat.whyAlone" : "chat.whyLocal")}</p>
        </>
      )}
      <button type="button" role="menuitem" onClick={() => { close(); onOpenMemories(key); }}>
        {t("editor.addMemoryInRoom", { name })}
      </button>
      {offers.map((o) => (
        <button
          key={`${o.memberId}-${o.part}-${o.roomKey}`}
          type="button"
          role="menuitem"
          onClick={() => { close(); if (o.result.ok) void onAdopt?.(o.result.plan); }}
        >
          <bdi>
            {t(o.part === "furniture" ? "build.othersFurnitureItem" : o.add ? "build.othersAddItem" : "build.othersUseItem", {
              room: names.roomByKey(o.into), name: names.member(o.memberId),
            })}
          </bdi>
        </button>
      ))}
      {canEdit ? (
        <button type="button" role="menuitem" onClick={() => { close(); onEdit(); }}>{t("build.othersEdit", { room: name })}</button>
      ) : null}
    </div>,
    document.body,
  );
}
