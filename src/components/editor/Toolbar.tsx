"use client";

import { useId } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { FURNITURE_KINDS } from "@/lib/plan/types";
import type { FurnitureItem, FurnitureKind, Room } from "@/lib/plan/types";
import styles from "./Toolbar.module.css";

export interface ToolbarProps {
  /** Null when the action is possible; otherwise the sentence saying why it is not. */
  addWhy: string | null;
  undoWhy: string | null;
  redoWhy: string | null;
  /** The chosen room, with what the room tools need to know about it. */
  selected: {
    room: Room;
    /** The room's name as shown to the visitor. */
    label: string;
    removeWhy: string | null;
    /** Rooms that share a wall with it. */
    neighbours: { key: string; label: string; door: boolean }[];
    furniture: FurnitureItem[];
  } | null;
  sheetOpen: boolean;
  /** `id` of the room sheet, for aria-controls. */
  sheetId: string;
  onAdd: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onRename: () => void;
  onRemove: () => void;
  onToggleDoor: (otherKey: string) => void;
  onAddFurniture?: (kind: FurnitureKind) => void;
  onRotateFurniture?: (id: string) => void;
  onRemoveFurniture?: (id: string) => void;
  /** A button that cannot act right now was pressed; `why` is its reason. */
  onBlocked: (why: string) => void;
}

/**
 * A button that stays reachable while it cannot act, so its reason can be
 * read (as a tooltip, by a screen reader, and in the status line when pressed).
 */
function Tool(
  { label, why, primary = false, onPress, onBlocked, expanded, controls }: {
    label: string;
    why: string | null;
    primary?: boolean;
    onPress: () => void;
    onBlocked: (why: string) => void;
    expanded?: boolean;
    controls?: string;
  },
) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        className={[primary ? "action" : "text-button", why ? styles.off : ""].filter(Boolean).join(" ")}
        aria-disabled={why ? true : undefined}
        aria-describedby={why ? id : undefined}
        aria-expanded={expanded}
        aria-controls={controls}
        title={why ?? undefined}
        onClick={() => (why ? onBlocked(why) : onPress())}
      >
        {label}
      </button>
      {why ? <span id={id} hidden>{why}</span> : null}
    </>
  );
}

export function Toolbar({
  addWhy, undoWhy, redoWhy, selected, sheetOpen, sheetId,
  onAdd, onUndo, onRedo, onRename, onRemove, onToggleDoor, onAddFurniture, onRotateFurniture, onRemoveFurniture, onBlocked,
}: ToolbarProps) {
  const t = useT();
  const none = selected ? null : t("editor.whyNoSelection");
  return (
    <div className={styles.toolbar} role="group" aria-label={t("editor.toolbarLabel")}>
      <div className={styles.bar}>
        <Tool label={t("editor.add")} why={addWhy} primary onPress={onAdd} onBlocked={onBlocked} />
        <Tool label={t("editor.undo")} why={undoWhy} onPress={onUndo} onBlocked={onBlocked} />
        <Tool label={t("editor.redo")} why={redoWhy} onPress={onRedo} onBlocked={onBlocked} />
      </div>

      <div
        className={styles.roomTools}
        role="group"
        aria-label={selected ? t("editor.roomTools", { name: selected.label }) : undefined}
      >
        {selected
          ? <p className={styles.roomName}><bdi>{selected.label}</bdi></p>
          : <p className={styles.hint}>{t("editor.chooseRoom")}</p>}
        <div className={styles.bar}>
          <Tool
            label={t("editor.rename")}
            why={none}
            onPress={onRename}
            onBlocked={onBlocked}
            expanded={selected ? sheetOpen : undefined}
            controls={selected && sheetOpen ? sheetId : undefined}
          />
          <Tool
            label={t("editor.remove")}
            why={none ?? selected?.removeWhy ?? null}
            onPress={onRemove}
            onBlocked={onBlocked}
          />
        </div>
        {selected ? (
          <fieldset className={styles.doors}>
            <legend className={styles.legend}>{t("editor.doorsLegend", { name: selected.label })}</legend>
            {selected.neighbours.length === 0 ? (
              <p className={styles.hint}>{t("editor.noNeighbours")}</p>
            ) : (
              <div className={styles.doorList}>
                {selected.neighbours.map((n) => (
                  <label key={n.key} className={styles.door}>
                    <input
                      type="checkbox"
                      className="tick"
                      checked={n.door}
                      onChange={() => onToggleDoor(n.key)}
                    />
                    <span dir="auto">{n.label}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        ) : null}
        {selected && onAddFurniture ? (
          <fieldset className={styles.doors}>
            <legend className={styles.legend}>{t("editor.furnitureLegend", { name: selected.label })}</legend>
            <div className={styles.furnGrid}>
              {FURNITURE_KINDS.map((kind) => (
                <button key={kind} type="button" className="text-button" onClick={() => onAddFurniture(kind)}>
                  + {t(`editor.furn_${kind}`)}
                </button>
              ))}
            </div>
            {selected.furniture.length > 0 ? (
              <div className={styles.furnGrid}>
                {selected.furniture.map((f) => (
                  <span key={f.id} className={styles.furnItem}>
                    <span>{t(`editor.furn_${f.kind}`)}</span>
                    {onRotateFurniture ? (
                      <button type="button" className="text-button" aria-label={t("editor.furnitureRotate")} onClick={() => onRotateFurniture(f.id)}>↻</button>
                    ) : null}
                    {onRemoveFurniture ? (
                      <button type="button" className="text-button" aria-label={t("editor.furnitureRemove")} onClick={() => onRemoveFurniture(f.id)}>×</button>
                    ) : null}
                  </span>
                ))}
              </div>
            ) : null}
          </fieldset>
        ) : null}
      </div>
    </div>
  );
}
