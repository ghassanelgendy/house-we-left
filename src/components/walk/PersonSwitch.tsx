"use client";

import { useT } from "@/components/i18n/LocaleProvider";
import { memberColor } from "@/lib/plan/colors";
import type { House } from "@/lib/plan/types";
import styles from "./PersonSwitch.module.css";

export interface PersonSwitchProps {
  house: House;
  /** Members who have a version, in the order to show them; anyone no longer in the house is left out. */
  memberIds: string[];
  currentId: string | null;
  onSwitch: (memberId: string) => void;
  /** Display name for a member id, already localised. */
  memberName: (memberId: string) => string;
}

/** "Walk it as …": one button per relative who drew the house. */
export function PersonSwitch({ house, memberIds, currentId, onSwitch, memberName }: PersonSwitchProps) {
  const t = useT();
  const present = memberIds.filter((id) => house.members.some((m) => m.id === id));
  if (present.length < 2) return null;
  return (
    <div className={styles.row} role="group" aria-label={t("walk.switchLabel")}>
      {present.map((id) => {
        const name = memberName(id);
        return (
          <button
            key={id}
            type="button"
            className={id === currentId ? styles.on : styles.person}
            aria-pressed={id === currentId}
            aria-label={t("walk.asPerson", { name })}
            onClick={() => onSwitch(id)}
          >
            <svg className={styles.chip} viewBox="0 0 16 16" aria-hidden="true">
              <rect width="16" height="16" />
              <circle cx="8" cy="8" r="4.5" fill={memberColor(house, id)} />
            </svg>
            <bdi>{name}</bdi>
          </button>
        );
      })}
    </div>
  );
}
