"use client";

import { useT } from "@/components/i18n/LocaleProvider";
import type { LayerVisibility } from "@/components/plan/PlanView";
import { memberColor } from "@/lib/plan/colors";
import type { House } from "@/lib/plan/types";
import styles from "./Layers.module.css";

export interface LayerLegendProps {
  house: House;
  /** Members who have a version, in the order to list them. */
  memberIds: string[];
  /** Whose plan is drawn in full. */
  frontId: string | null;
  /** Visibility state ("full" | "ghost" | "hidden") per member id. */
  visibility: Record<string, LayerVisibility>;
  onFront: (memberId: string) => void;
  onToggle: (memberId: string) => void;
  /** Isolate the front member and this member side-by-side (or restore all if already isolated). */
  onIsolatePair?: (memberId: string) => void;
  /** Toggle shading all non-front members softly behind the front plan. */
  onShadeOthers?: () => void;
  /** Restore all outlines to full visibility. */
  onShowAll?: () => void;
  /** Display name for a member id, already localised. */
  memberName: (memberId: string) => string;
}

const VIS_KEY: Record<LayerVisibility, string> = {
  full: "layers.stateFull",
  ghost: "layers.stateGhost",
  hidden: "layers.stateHidden",
};

/** Who drew which colour: tap a name to bring that version forward, isolate a pair, or cycle Full / Shaded / Hidden. */
export function LayerLegend({
  house, memberIds, frontId, visibility, onFront, onToggle, onIsolatePair, onShadeOthers, onShowAll, memberName,
}: LayerLegendProps) {
  const t = useT();
  const canPair = Boolean(onIsolatePair && frontId && memberIds.length > 2);
  const frontName = frontId ? memberName(frontId) : "";
  const others = memberIds.filter((id) => id !== frontId);
  const allOthersShaded = others.length > 0 && others.every((id) => (visibility[id] ?? "full") === "ghost");
  const someNotFull = others.some((id) => (visibility[id] ?? "full") !== "full");

  return (
    <div className={styles.legendWrap}>
      <ul className={styles.legend} aria-label={t("layers.legendLabel")}>
        {memberIds.map((id) => {
          const name = memberName(id);
          const front = id === frontId;
          const vis: LayerVisibility = front ? "full" : (visibility[id] ?? "full");
          const shown = vis !== "hidden";
          const pairIsolated =
            canPair &&
            !front &&
            shown &&
            memberIds.every((m) => m === frontId || m === id || (visibility[m] ?? "full") === "hidden");

          return (
            <li key={id} className={styles.member}>
              <svg className={styles.chip} viewBox="0 0 20 20" aria-hidden="true">
                <rect width="20" height="20" />
                <rect
                  x="4.5"
                  y="4.5"
                  width="11"
                  height="11"
                  fill="none"
                  strokeWidth="3"
                  stroke={memberColor(house, id)}
                  strokeOpacity={vis === "ghost" ? 0.4 : vis === "hidden" ? 0.2 : 1}
                  strokeDasharray={vis === "ghost" ? "3 2" : undefined}
                />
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
                    data-vis={vis}
                    aria-label={t("layers.cycleVisibility", { name, state: t(VIS_KEY[vis]) })}
                    onClick={() => onToggle(id)}
                  >
                    {t(VIS_KEY[vis])}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {others.length > 0 && (onShadeOthers || (someNotFull && onShowAll)) ? (
        <div className={styles.legendActions}>
          {onShadeOthers ? (
            <button
              type="button"
              className={`text-button ${styles.shadeBtn}`}
              aria-pressed={allOthersShaded}
              aria-label={t("layers.shadeOthersAria")}
              onClick={onShadeOthers}
            >
              {t(allOthersShaded ? "layers.shadeOthersOn" : "layers.shadeOthers")}
            </button>
          ) : null}
          {someNotFull && onShowAll ? (
            <button
              type="button"
              className="text-button"
              aria-label={t("layers.showAllAria")}
              onClick={onShowAll}
            >
              {t("layers.showAll")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}