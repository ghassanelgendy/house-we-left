"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import type { House } from "@/lib/plan/types";
import { MAX_TITLE, cleanText } from "@/lib/store/localStore";
import type { HouseStore } from "@/lib/store/types";
import type { SaveStatus } from "./useAutosave";
import styles from "./LocalHouse.module.css";

export interface HouseTitleProps {
  house: House;
  store: HouseStore;
  onRenamed: () => Promise<void>;
  /** The title's own save status; `retry` tries a failed rename again, with the text still typed. */
  reportStatus: (s: SaveStatus, retry?: () => void, error?: unknown) => void;
}

/**
 * The house name, as the page's heading, edited in place by the person who
 * may rename it. Saved through `store.renameHouse` with the same rules as the
 * server: trimmed, inner spaces made one, 1 to 80 characters.
 */
export function HouseTitle({ house, store, onRenamed, reportStatus }: HouseTitleProps) {
  const t = useT();
  const titleId = useId();
  const [title, setTitle] = useState(house.title);
  const [typed, setTyped] = useState(house.title);
  /** The text as typed right now, for a retry started from the status line. */
  const typedNow = useRef(typed);
  const failed = useRef(false);
  useEffect(() => {
    typedNow.current = typed;
  });

  const saveTitle = async () => {
    const raw = typedNow.current;
    const next = cleanText(raw, MAX_TITLE);
    if (next === null || next === title) {
      setTyped(title);
      // Nothing left to save: a failed rename that was undone is no longer an error.
      if (failed.current) {
        failed.current = false;
        reportStatus("saved");
      }
      return;
    }
    reportStatus("saving");
    try {
      await store.renameHouse(house.id, next);
      failed.current = false;
      setTitle(next);
      // Only tidied when the person has not typed on meanwhile.
      if (typedNow.current === raw) setTyped(next);
      reportStatus("saved");
      void onRenamed();
    } catch (e) {
      // The typed name stays, so it can be saved again with Retry (or by leaving the field).
      failed.current = true;
      reportStatus("error", () => void saveTitle(), e);
    }
  };

  return (
    <div>
      <h1 className="visually-hidden" dir="auto">{title}</h1>
      <label className="visually-hidden" htmlFor={titleId}>{t("build.titleLabel")}</label>
      <input
        id={titleId}
        className={styles.title}
        type="text"
        dir="auto"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={MAX_TITLE}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={() => void saveTitle()}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setTyped(title);
            if (failed.current) {
              failed.current = false;
              reportStatus("saved");
            }
          }
        }}
      />
    </div>
  );
}
