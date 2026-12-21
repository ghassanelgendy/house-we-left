"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import type { ChatLine } from "@/lib/chat";
import { CHAT_HOUSE, MAX_CHAT_TEXT } from "@/lib/plan/types";
import styles from "./RoomChat.module.css";

/**
 * The chat window of a house: everyone sees the same lines, and a line may
 * be tagged with a room. It only draws what ChatHub gives it; a line the
 * visitor sends appears at once ("Sending…") and is confirmed (or offered
 * again) by the hub. A dialog the keyboard can leave with Escape.
 */
export function RoomChat({
  lines, loaded, failed, memberId, roomKey, seen, othersCount, colorOf, roomName, memberName,
  onSend, onRetry, onDiscard, onClose,
}: {
  lines: ChatLine[];
  loaded: boolean;
  failed: boolean;
  memberId: string | null;
  /** The room the chat was opened from, which new lines are tagged with until it is cleared; CHAT_HOUSE for none. */
  roomKey: string;
  /** Who has seen the visitor's newest line. */
  seen: { lineId: string; memberIds: string[] } | null;
  /** How many other people are in the house. */
  othersCount: number;
  colorOf: (memberId: string) => string;
  roomName: (key: string) => string;
  memberName: (id: string) => string;
  onSend: (text: string, about: string | null) => void;
  onRetry: (id: string) => void;
  onDiscard: (id: string) => void;
  onClose: () => void;
}) {
  const [about, setAbout] = useState<string | null>(roomKey === CHAT_HOUSE ? null : roomKey);
  const t = useT();
  const titleId = useId();
  const [text, setText] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);

  // New lines scroll into view unless the reader scrolled up to look at older ones.
  useEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines, seen]);

  useEffect(() => {
    field.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const send = (e?: FormEvent) => {
    e?.preventDefault();
    const body = text.trim();
    if (!body) return;
    // Cleared and shown at once; the hub confirms it in the background.
    setText("");
    stick.current = true;
    onSend(body, about);
    field.current?.focus();
  };

  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const seenText = (ids: string[]) => {
    if (ids.length === 0) return t("chat.sent");
    if (othersCount > 0 && ids.length >= othersCount) return t("chat.seenAll");
    return t("chat.seenBy", { names: ids.map(memberName).join(", ") });
  };

  return (
    <section className={styles.chat} role="dialog" aria-labelledby={titleId} data-chat>
      <header className={styles.head}>
        <h2 id={titleId} className={styles.title}>{t("chat.title")}</h2>
        <button type="button" className="text-button" onClick={onClose}>{t("chat.close")}</button>
      </header>
      <ol
        ref={list}
        className={styles.lines}
        aria-live="polite"
        aria-label={t("chat.linesLabel")}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {!loaded && !failed ? <li className={styles.note}>{t("chat.loading")}</li> : null}
        {loaded && lines.length === 0 ? <li className={styles.note}>{t("chat.empty")}</li> : null}
        {lines.map((m) => (
          <li key={m.id} className={m.memberId === memberId ? styles.mine : styles.theirs} data-state={m.state}>
            <span className={styles.who}>
              <i style={{ background: colorOf(m.memberId) }} aria-hidden="true" />
              <bdi>{m.memberId === memberId ? t("chat.you") : memberName(m.memberId)}</bdi>
              <time dateTime={m.createdAt}>{time(m.createdAt)}</time>
            </span>
            {m.roomKey !== CHAT_HOUSE ? <p className={styles.tag}>{t("chat.about", { room: roomName(m.roomKey) })}</p> : null}
            <p className={styles.text} dir="auto">{m.text}</p>
            {m.state === "sending" ? <p className={styles.status}>{t("chat.sending")}</p> : null}
            {m.state === "failed" ? (
              <p className={styles.statusFailed} role="alert">
                {t("chat.sendFailed")}{" "}
                <button type="button" className="text-button" onClick={() => onRetry(m.id)}>{t("chat.retry")}</button>
                {" "}
                <button type="button" className="text-button" onClick={() => onDiscard(m.id)}>{t("chat.discard")}</button>
              </p>
            ) : null}
            {seen && seen.lineId === m.id && !m.state ? <p className={styles.status}>{seenText(seen.memberIds)}</p> : null}
          </li>
        ))}
      </ol>
      <p className={styles.problem} role="status">{failed ? t("chat.failed") : ""}</p>
      {memberId ? (
        <form className={styles.form} onSubmit={send}>
          {about ? (
            <button type="button" className={styles.aboutChip} onClick={() => setAbout(null)} aria-label={t("chat.clearAbout")}>
              <bdi>{t("chat.about", { room: roomName(about) })}</bdi> ×
            </button>
          ) : null}
          <textarea
            ref={field}
            value={text}
            rows={2}
            maxLength={MAX_CHAT_TEXT}
            placeholder={t("chat.placeholder")}
            aria-label={t("chat.placeholder")}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) send();
            }}
          />
          <button type="submit" className="action" disabled={text.trim() === ""}>{t("chat.send")}</button>
        </form>
      ) : null}
    </section>
  );
}
