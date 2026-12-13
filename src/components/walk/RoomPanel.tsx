"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { AddPin } from "@/components/pins/AddPin";
import { PinList } from "@/components/pins/PinList";
import type { PinListProps } from "@/components/pins/PinList";
import type { PinKind } from "@/lib/plan/types";
import styles from "./Walk.module.css";

export { usePinMedia } from "@/components/pins/usePinMedia";
export type { PinMedia, PinMediaMap } from "@/components/pins/usePinMedia";

export interface RoomPanelProps extends Omit<PinListProps, "onDeleted"> {
  /** The current room's name, already localised. */
  name: string;
  roomKey: string;
  /** Who adds memories here; the store's current member when omitted. */
  memberId?: string | null;
  /** Called after a memory is added or deleted, so the house can be read again. */
  onChanged?: () => void | Promise<void>;
}

/** What the family remembers in the room the visitor is standing in, and a way to add to it. */
export function RoomPanel({ name, roomKey, memberId, onChanged, ...list }: RoomPanelProps) {
  const t = useT();
  const { pins, house, store, locale } = list;
  const [adding, setAdding] = useState<PinKind | null>(null);
  const [said, setSaid] = useState("");
  const addButton = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);

  const closeForm = (message: string) => {
    setAdding(null);
    setSaid(message);
    window.setTimeout(() => addButton.current?.focus(), 0);
  };

  return (
    <section className={styles.room}>
      <div className={styles.roomList} aria-live="polite">
        <h2 ref={heading} className={styles.roomName} dir="auto" tabIndex={-1}>{name}</h2>
        {pins.length === 0 ? (
          <p className={styles.empty}>{t("walk.emptyRoom")}</p>
        ) : (
          <PinList
            {...list}
            onDeleted={() => {
              setSaid(t("pins.deleted"));
              void onChanged?.();
              heading.current?.focus();
            }}
          />
        )}
      </div>

      {store.readOnly ? (
        <div className={styles.demoHint}>
          <p>{t("pins.demoAttachHint")}</p>
          <Link className="action-secondary" href="/build">{t("pins.demoAttachCta")}</Link>
        </div>
      ) : adding ? (
        <AddPin
          house={house}
          roomKey={roomKey}
          store={store}
          locale={locale}
          memberId={memberId}
          roomName={name}
          initialKind={adding}
          onAdded={() => {
            void onChanged?.();
            closeForm(t("pins.added"));
          }}
          onCancel={() => closeForm("")}
        />
      ) : (
        <div className={styles.quickAddWrap}>
          <p className={styles.quickAddLabel}>{t("pins.quickAddTitle")}</p>
          <div className={styles.quickAdd}>
            <button
              ref={addButton}
              type="button"
              className={`action-secondary ${styles.quickBtn}`}
              onClick={() => { setSaid(""); setAdding("text"); }}
            >
              <svg className={styles.quickIcon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M4 16h12M5 13l7.5-7.5 2.5 2.5L7.5 15.5 5 16v-3z" />
              </svg>
              <span>{t("pins.quickNote")}</span>
            </button>
            <button
              type="button"
              className={`action-secondary ${styles.quickBtn}`}
              onClick={() => { setSaid(""); setAdding("photo"); }}
            >
              <svg className={styles.quickIcon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <rect x="3" y="5" width="14" height="11" rx="1" />
                <circle cx="10" cy="10.5" r="2.7" />
                <path d="M7 5l1.2-2h3.6L13 5" />
              </svg>
              <span>{t("pins.quickPhoto")}</span>
            </button>
            <button
              type="button"
              className={`action-secondary ${styles.quickBtn}`}
              onClick={() => { setSaid(""); setAdding("voice"); }}
            >
              <svg className={styles.quickIcon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <rect x="7.5" y="3" width="5" height="8.5" rx="2.5" />
                <path d="M5 10.5a5 5 0 0 0 10 0M10 15.5V18M7.5 18h5" />
              </svg>
              <span>{t("pins.quickVoice")}</span>
            </button>
          </div>
        </div>
      )}
      <p className="visually-hidden" role="status">{said}</p>
    </section>
  );
}
