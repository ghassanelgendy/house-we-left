"use client";

import { useT } from "@/components/i18n/LocaleProvider";
import { memberColor } from "@/lib/plan/colors";
import type { House } from "@/lib/plan/types";
import styles from "./Layers.module.css";

export interface LayerLegendProps {
  house: House;
  /** Members who have a version, in the order to list them. */
  memberIds: string[];
  /** Whose plan is drawn in full. */
  frontId: string | null;
  /** Members whose outline is switched off. */
  hiddenIds: string[];
  onFront: (memberId: string) => void;
  onToggle: (memberId: string) => void;
  /** Isolate the front member and this member side-by-side (or restore all if already isolated). */
  onIsolatePair?: (memberId: string) => void;
  /** Restore all hidden outlines. */
  onShowAll?: () => void;
  /** Display name for a member id, already localised. */
  memberName: (memberId: string) => string;
}

/** Who drew which colour: tap a name to bring that version forward, isolate a pair, or switch an outline off. */
export function LayerLegend({
  house, memberIds, frontId, hiddenIds, onFront, onToggle, onIsolatePair, onShowAll, memberName,
}: LayerLegendProps) {
  const t = useT();
  const canPair = Boolean(onIsolatePair && frontId && memberIds.length > 2);
  const frontName = frontId ? memberName(frontId) : "";

  return (
    <div className={styles.legendWrap}>
      <ul className={styles.legend} aria-label={t("layers.legendLabel")}>
        {memberIds.map((id) => {
          const name = memberName(id);
          const front = id === frontId;
          const shown = !hiddenIds.includes(id);
          const pairIsolated =
            canPair &&
            !front &&
            shown &&
            memberIds.every((m) => m === frontId || m === id || hiddenIds.includes(m));

          return (
            <li key={id} className={styles.member}>
              <svg className={styles.chip} viewBox="0 0 20 20" aria-hidden="true">
                <rect width="20" height="20" />
                <rect x="4.5" y="4.5" width="11" height="11" fill="none" strokeWidth="3" stroke={memberColor(house, id)} />
              </svg>
              <button
                type="button"
                className={front ? styles.nameOn : styles.name}
                aria-pressed={front}
                aria-label={t("layers.bringFront", { name })}
                onClick={() => onFront(id)}
              >
                <bdi>{name}</bdi>
              </button>
              {front ? (
                <span className={styles.state}>{t("layers.front")}</span>
              ) : (
                <>
                  {canPair && onIsolatePair ? (
                    <button
                      type="button"
                      className={`text-button ${styles.compare}`}
                      aria-pressed={pairIsolated}
                      aria-label={t("layers.comparePairAria", { front: frontName, name })}
                      onClick={() => onIsolatePair(id)}
                    >
                      {t("layers.comparePair")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={`text-button ${styles.toggle}`}
                    aria-pressed={shown}
                    aria-label={t("layers.toggle", { name })}
                    onClick={() => onToggle(id)}
                  >
                    {t(shown ? "layers.shown" : "layers.hidden")}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {hiddenIds.length > 0 && onShowAll ? (
        <div className={styles.legendActions}>
          <button
            type="button"
            className="text-button"
            aria-label={t("layers.showAllAria")}
            onClick={onShowAll}
          >
            {t("layers.showAll")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
