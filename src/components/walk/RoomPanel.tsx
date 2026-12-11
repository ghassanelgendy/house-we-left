"use client";

import { useRef, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { AddPin } from "@/components/pins/AddPin";
import { PinList } from "@/components/pins/PinList";
import type { PinListProps } from "@/components/pins/PinList";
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
  const [adding, setAdding] = useState(false);
  const [said, setSaid] = useState("");
  const addButton = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);

  const closeForm = (message: string) => {
    setAdding(false);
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

      {store.readOnly ? null : adding ? (
        <AddPin
          house={house}
          roomKey={roomKey}
          store={store}
          locale={locale}
          memberId={memberId}
          roomName={name}
          onAdded={() => {
            void onChanged?.();
            closeForm(t("pins.added"));
          }}
          onCancel={() => closeForm("")}
        />
      ) : (
        <p>
          <button
            ref={addButton}
            type="button"
            className="text-button"
            onClick={() => {
              setSaid("");
              setAdding(true);
            }}
          >
            {t("pins.addButton")}
          </button>
        </p>
      )}
      <p className="visually-hidden" role="status">{said}</p>
    </section>
  );
}
