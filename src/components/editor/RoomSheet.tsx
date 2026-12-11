"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { MAX_ROOM_NAME } from "@/lib/plan/editor";
import { ROOM_KINDS } from "@/lib/plan/types";
import type { Room, RoomKind } from "@/lib/plan/types";
import { guessKind } from "@/lib/plan/wizard";
import styles from "./RoomSheet.module.css";

export interface RoomSheetProps {
  /** `id` of the panel, so the button that opens it can point at it. */
  id: string;
  room: Room;
  onSave: (name: string, kind: RoomKind) => void;
  onCancel: () => void;
}

/**
 * Name and kind of one room, as a panel in the paper column (not a dialog).
 * Mount it with `key={room.key}` so a different room starts from its own values.
 */
export function RoomSheet({ id, room, onSave, onCancel }: RoomSheetProps) {
  const t = useT();
  const nameId = useId();
  const errorId = useId();
  const [name, setName] = useState(room.name);
  const [kind, setKind] = useState<RoomKind>(room.kind);
  /** The kind follows the name until the visitor picks one by hand. */
  const [guessing, setGuessing] = useState(room.kind === "other" || room.kind === guessKind(room.name));
  const [missing, setMissing] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() === "") {
      setMissing(true);
      field.current?.focus();
      return;
    }
    onSave(name, kind);
  };

  return (
    <form
      id={id}
      className={styles.sheet}
      aria-label={t("editor.sheetTitle")}
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onCancel();
      }}
    >
      <div className={styles.row}>
        <label htmlFor={nameId}>{t("editor.nameLabel")}</label>
        <input
          ref={field}
          id={nameId}
          className="field"
          type="text"
          dir="auto"
          autoComplete="off"
          maxLength={MAX_ROOM_NAME}
          value={name}
          aria-invalid={missing ? true : undefined}
          aria-describedby={missing ? errorId : undefined}
          onChange={(e) => {
            const next = e.target.value;
            setName(next);
            setMissing(false);
            if (guessing) setKind(guessKind(next));
          }}
        />
        {missing ? <p id={errorId} className={styles.error} role="alert">{t("editor.nameMissing")}</p> : null}
      </div>

      <fieldset className={styles.kinds}>
        <legend className={styles.legend}>{t("editor.kindLegend")}</legend>
        <div className={styles.kindGrid}>
          {ROOM_KINDS.map((k) => (
            <label key={k} className={styles.kind}>
              <input
                type="radio"
                className="tick"
                name={`${nameId}-kind`}
                value={k}
                checked={kind === k}
                onChange={() => {
                  setKind(k);
                  setGuessing(false);
                }}
              />
              <span>{t(`editor.kind_${k}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.buttons}>
        <button type="submit" className="action">{t("editor.save")}</button>
        <button type="button" className="text-button" onClick={onCancel}>{t("editor.cancel")}</button>
      </div>
    </form>
  );
}
