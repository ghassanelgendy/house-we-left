"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { memberColor } from "@/lib/plan/colors";
import { CHAT_HOUSE, MAX_CHAT_TEXT } from "@/lib/plan/types";
import type { ChatMessage, House } from "@/lib/plan/types";
import type { HouseStore } from "@/lib/store/types";
import { setOpenChat } from "./chatBus";
import styles from "./RoomChat.module.css";

/** How often an open chat asks for new lines. */
const POLL_MS = 3000;

/**
 * The chat inside one room: everyone in the house sees the same lines, so a
 * room's plan can be talked out. It asks for new lines every few seconds
 * while it is open and the tab is showing, and is a dialog the keyboard can
 * leave with Escape.
 */
export function RoomChat({ house, store, memberId, roomKey, roomName, memberName, onClose }: {
  house: House;
  store: HouseStore;
  memberId: string | null;
  /** The room the chat was opened from, which new lines are tagged with until it is cleared; CHAT_HOUSE for none. */
  roomKey: string;
  roomName: (key: string) => string;
  memberName: (id: string) => string;
  onClose: () => void;
}) {
  const [about, setAbout] = useState<string | null>(roomKey === CHAT_HOUSE ? null : roomKey);
  const t = useT();
  const titleId = useId();
  const [lines, setLines] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const last = useRef<string | undefined>(undefined);
  const list = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);

  // Reads the lines, then keeps asking for newer ones.
  useEffect(() => {
    let live = true;
    last.current = undefined;
    const read = async () => {
      if (document.visibilityState === "hidden" || !store.listChat) return;
      try {
        const got = await store.listChat(house.id, null, last.current);
        if (!live) return;
        setFailed(false);
        setLoaded(true);
        if (got.length > 0) {
          last.current = got[got.length - 1]!.createdAt;
          setLines((old) => {
            const seen = new Set(old.map((m) => m.id));
            return [...old, ...got.filter((m) => !seen.has(m.id))];
          });
        }
      } catch {
        if (live) setFailed(true);
      }
    };
    void read();
    const timer = window.setInterval(() => void read(), POLL_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [store, house.id]);

  // New lines scroll into view unless the reader scrolled up to look at older ones.
  useEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  useEffect(() => {
    setOpenChat(true);
    return () => setOpenChat(false);
  }, []);

  useEffect(() => {
    field.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const body = text.trim();
    if (!body || sending || !store.sendChat) return;
    setSending(true);
    try {
      const sent = await store.sendChat(house.id, about, body);
      setText("");
      setFailed(false);
      stick.current = true;
      last.current = sent.createdAt > (last.current ?? "") ? sent.createdAt : last.current;
      setLines((old) => (old.some((m) => m.id === sent.id) ? old : [...old, sent]));
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
      field.current?.focus();
    }
  };

  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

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
          <li key={m.id} className={m.memberId === memberId ? styles.mine : styles.theirs}>
            <span className={styles.who}>
              <i style={{ background: memberColor(house, m.memberId) }} aria-hidden="true" />
              <bdi>{m.memberId === memberId ? t("chat.you") : memberName(m.memberId)}</bdi>
              <time dateTime={m.createdAt}>{time(m.createdAt)}</time>
            </span>
            {m.roomKey !== CHAT_HOUSE ? <p className={styles.tag}>{t("chat.about", { room: roomName(m.roomKey) })}</p> : null}
            <p className={styles.text} dir="auto">{m.text}</p>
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
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) void send();
            }}
          />
          <button type="submit" className="action" disabled={sending || text.trim() === ""}>{t("chat.send")}</button>
        </form>
      ) : null}
    </section>
  );
}
