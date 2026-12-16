"use client";

import { useId, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { furniturePaths } from "@/lib/plan/furnitureSvg";
import { MAX_FURNITURE_LABEL, READY_FURNITURE } from "@/lib/plan/types";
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
  /** A room inside the selected room; absent when no room is selected. */
  onAddInside?: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onRename: () => void;
  onRemove: () => void;
  onToggleDoor: (otherKey: string) => void;
  onAddFurniture?: (kind: FurnitureKind, label?: string) => void;
  onRotateFurniture?: (id: string) => void;
  onRemoveFurniture?: (id: string) => void;
  onOpenRoomMemories?: () => void;
  onChatRoom?: () => void;
  /** Why chat is not available, shown with a disabled chat button. */
  chatWhy?: string;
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

/** "Add your own": type what it is, press Add, and it appears in the room as a labelled box. */
function CustomItem({ onAdd }: { onAdd: (label: string) => void }) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState("");
  const submit = () => {
    const label = text.trim();
    if (!label) return;
    onAdd(label);
    setText("");
  };
  return (
    <div className={styles.custom}>
      <label htmlFor={id} className={styles.customLabel}>{t("editor.customLabel")}</label>
      <div className={styles.customRow}>
        <input
          id={id}
          className="field"
          type="text"
          dir="auto"
          autoComplete="off"
          maxLength={MAX_FURNITURE_LABEL}
          placeholder={t("editor.customPlaceholder")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            submit();
          }}
        />
        <button type="button" className="action" disabled={text.trim() === ""} onClick={submit}>
          {t("editor.customAdd")}
        </button>
      </div>
    </div>
  );
}

export function Toolbar({
  addWhy, undoWhy, redoWhy, selected, sheetOpen, sheetId,
  onAdd, onAddInside, onUndo, onRedo, onRename, onRemove, onToggleDoor, onAddFurniture, onRotateFurniture, onRemoveFurniture, onOpenRoomMemories, onChatRoom, chatWhy, onBlocked,
}: ToolbarProps) {
  const t = useT();
  const none = selected ? null : t("editor.whyNoSelection");
  return (
    <div className={styles.toolbar} role="group" aria-label={t("editor.toolbarLabel")}>
      <div className={styles.bar} data-tour="add">
        <Tool label={t("editor.add")} why={addWhy} primary onPress={onAdd} onBlocked={onBlocked} />
        <Tool label={t("editor.addInside")} why={addWhy ?? (onAddInside ? null : t("editor.whyNoSelection"))} onPress={onAddInside ?? (() => undefined)} onBlocked={onBlocked} />
        <Tool label={t("editor.undo")} why={undoWhy} onPress={onUndo} onBlocked={onBlocked} />
        <Tool label={t("editor.redo")} why={redoWhy} onPress={onRedo} onBlocked={onBlocked} />
      </div>

      <div
        className={styles.roomTools}
        data-tour="room"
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
          <details className={styles.more} data-tour="doors">
            <summary className={styles.summary}>{t("editor.doorsLegend", { name: selected.label })}</summary>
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
          </details>
        ) : null}
        {selected && onAddFurniture ? (
          <details className={styles.more} data-tour="furniture">
            <summary className={styles.summary}>{t("editor.furnitureLegend", { name: selected.label })}</summary>
            <p className={styles.furnHint}>{t("editor.furnitureHint")}</p>
            <div className={styles.furnCatalog}>
              {READY_FURNITURE.map((kind) => (
                <button key={kind} type="button" className={styles.furnBtn} onClick={() => onAddFurniture(kind)}>
                  <svg className={styles.furnIcon} viewBox="-20 -20 40 40" aria-hidden="true" dangerouslySetInnerHTML={{ __html: furniturePaths(kind) }} />
                  <span>{t(`editor.furn_${kind}`)}</span>
                </button>
              ))}
            </div>
            <CustomItem onAdd={(label) => onAddFurniture("custom", label)} />
            {selected.furniture.length > 0 ? (
              <div className={styles.furnPlaced}>
                {selected.furniture.map((f) => (
                  <span key={f.id} className={styles.furnItem}>
                    <svg className={styles.furnIconSmall} viewBox="-20 -20 40 40" aria-hidden="true" dangerouslySetInnerHTML={{ __html: furniturePaths(f.kind, f.label) }} />
                    <span dir="auto">{f.label ?? t(`editor.furn_${f.kind}`)}</span>
                    {onRotateFurniture ? (
                      <button type="button" className={styles.furnAction} aria-label={t("editor.furnitureRotate")} title={t("editor.furnitureRotate")} onClick={() => onRotateFurniture(f.id)}>↻</button>
                    ) : null}
                    {onRemoveFurniture ? (
                      <button type="button" className={styles.furnAction} aria-label={t("editor.furnitureRemove")} title={t("editor.furnitureRemove")} onClick={() => onRemoveFurniture(f.id)}>×</button>
                    ) : null}
                  </span>
                ))}
              </div>
            ) : null}
          </details>
        ) : null}
        {onChatRoom ? (
          <div className={styles.memoryJump} data-tour="chat">
            <button type="button" className="action-secondary" onClick={onChatRoom}>
              {selected ? t("chat.openAbout", { room: selected.label }) : t("chat.open")}
            </button>
          </div>
        ) : null}
        {!onChatRoom && chatWhy ? (
          <div className={styles.memoryJump}>
            <button type="button" className="action-secondary" aria-disabled="true" onClick={() => undefined}>{t("chat.open")}</button>
            <p>{chatWhy}</p>
          </div>
        ) : null}
        {selected && onOpenRoomMemories ? (
          <div className={styles.memoryJump} data-tour="memory">
            <button type="button" className="action-secondary" onClick={onOpenRoomMemories}>
              {t("editor.addMemoryInRoom", { name: selected.label })}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
