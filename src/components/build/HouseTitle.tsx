"use client";

import { useId, useState } from "react";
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
  setStatus: (s: SaveStatus) => void;
}

/**
 * The house name, as the page's heading, edited in place by the person who
 * may rename it. Saved through `store.renameHouse` with the same rules as the
 * server: trimmed, inner spaces made one, 1 to 80 characters.
 */
export function HouseTitle({ house, store, onRenamed, setStatus }: HouseTitleProps) {
  const t = useT();
  const titleId = useId();
  const [title, setTitle] = useState(house.title);
  const [typed, setTyped] = useState(house.title);

  const saveTitle = async () => {
    const next = cleanText(typed, MAX_TITLE);
    if (next === null || next === title) return setTyped(title);
    setStatus("saving");
    try {
      await store.renameHouse(house.id, next);
      setTitle(next);
      setTyped(next);
      setStatus("saved");
      void onRenamed();
    } catch {
      setTyped(title);
      setStatus("error");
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
          if (e.key === "Escape") setTyped(title);
        }}
      />
    </div>
  );
}
