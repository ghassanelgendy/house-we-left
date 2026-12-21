"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useNames } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { mergeLines, newestFromOthers, seenBy, titleWithUnread, unreadCount } from "@/lib/chat";
import type { ChatLine, ChatRead } from "@/lib/chat";
import { memberColor } from "@/lib/plan/colors";
import { CHAT_HOUSE } from "@/lib/plan/types";
import type { ChatMessage, House, Locale } from "@/lib/plan/types";
import type { HouseStore } from "@/lib/store/types";
import { OPEN_CHAT_EVENT } from "./chatBus";
import { RoomChat } from "./RoomChat";
import styles from "./ChatHub.module.css";

/** How often the chat asks for new lines: quickly while it is open, gently otherwise. */
const OPEN_MS = 3000;
const CLOSED_MS = 6000;
const SHOW_MS = 9000;
const MAX_SHOWN = 3;

const readKey = (houseId: string, memberId: string) => `hwl.chat.read.${houseId}.${memberId}`;

function storedRead(houseId: string, memberId: string): string | null {
  try {
    return window.localStorage.getItem(readKey(houseId, memberId));
  } catch {
    return null;
  }
}

/**
 * The house's chat, on every tab: one button (with the number of lines not
 * yet read), pop-ups for new lines, and the chat window. It is the only
 * thing that asks the server for chat lines, so a line is announced once.
 * A line the visitor writes shows at once and is confirmed in the
 * background; the window says who has seen the visitor's newest line.
 */
export function ChatHub({ house, store, memberId, locale }: {
  house: House;
  store: HouseStore;
  memberId: string | null;
  locale: Locale;
}) {
  const t = useT();
  const names = useNames(house, locale);
  const enabled = typeof store.listChat === "function" && memberId !== null && house.members.length > 1;

  const [lines, setLines] = useState<ChatLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reads, setReads] = useState<ChatRead[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [popped, setPopped] = useState<ChatMessage[]>([]);
  /** The newest line this visitor has read, as a server timestamp. */
  const [readAt, setReadAt] = useState<string | null>(() => (memberId ? storedRead(house.id, memberId) : null));

  const cursor = useRef<string | undefined>(undefined);
  const started = useRef(false);
  const announced = useRef(new Set<string>());
  const openRef = useRef<string | null>(null);
  const readAtRef = useRef<string | null>(readAt);
  useEffect(() => {
    readAtRef.current = readAt;
    // Whatever is read needs no pop-up any more.
    if (readAt) queueMicrotask(() => setPopped((old) => (old.some((m) => Date.parse(m.createdAt) <= Date.parse(readAt)) ? old.filter((m) => Date.parse(m.createdAt) > Date.parse(readAt)) : old)));
  }, [readAt]);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  const wake = useRef<(() => void) | null>(null);

  // Someone asked for the chat (a menu, the toolbar, a pop-up).
  useEffect(() => {
    if (!enabled) return;
    const onOpen = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      setOpen(typeof key === "string" && key !== "" ? key : CHAT_HOUSE);
      setPopped([]);
      wake.current?.();
    };
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
  }, [enabled]);

  // The one poll: new lines (and who has read them while the window is open).
  useEffect(() => {
    if (!enabled || !store.listChat) return;
    const listChat = store.listChat.bind(store);
    let live = true;
    let timer: number | null = null;
    let running = false;
    const timers = new Set<number>();

    const readLines = async () => {
      const got = await listChat(house.id, null, cursor.current);
      if (!live) return;
      setFailed(false);
      setLoaded(true);
      const firstRead = !started.current;
      started.current = true;
      if (got.length === 0) return;
      cursor.current = got[got.length - 1]!.createdAt;
      // The first answer is what was said before: it is history, not news.
      const readUpTo = readAtRef.current ? Date.parse(readAtRef.current) : -1;
      // Not news: my own lines, ones already announced, and ones I have already read (on any device).
      const news = firstRead ? [] : got.filter((m) => m.memberId !== memberId && !announced.current.has(m.id) && Date.parse(m.createdAt) > readUpTo);
      for (const m of got) announced.current.add(m.id);
      setLines((old) => mergeLines(old, got));
      if (news.length === 0 || openRef.current !== null) return;
      setPopped((old) => [...old, ...news.filter((m) => !old.some((o) => o.id === m.id))].slice(-MAX_SHOWN));
      for (const m of news) {
        const gone = window.setTimeout(() => {
          timers.delete(gone);
          setPopped((old) => old.filter((o) => o.id !== m.id));
        }, SHOW_MS);
        timers.add(gone);
      }
    };

    const readReads = async () => {
      if (!store.chatReads) return;
      try {
        const got = await store.chatReads(house.id);
        if (!live) return;
        setReads(got);
        const mine = got.find((r) => r.memberId === memberId);
        // What the account says I have read wins over this browser's guess, if it is newer.
        if (mine) setReadAt((was) => (was === null || Date.parse(mine.readAt) > Date.parse(was) ? mine.readAt : was));
      } catch {
        // "Seen" is a nicety: a failed read just shows less.
      }
    };

    let readsLoaded = false;
    const tick = async () => {
      if (running) return;
      running = true;
      try {
        if (document.visibilityState === "visible") {
          await readLines();
          if (openRef.current !== null || !readsLoaded) {
            readsLoaded = true;
            await readReads();
          }
        }
      } catch {
        if (live) setFailed(true);
      } finally {
        running = false;
        if (live) {
          if (timer !== null) window.clearTimeout(timer);
          timer = window.setTimeout(() => void tick(), openRef.current !== null ? OPEN_MS : CLOSED_MS);
        }
      }
    };
    wake.current = () => void tick();
    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    void tick();
    return () => {
      live = false;
      wake.current = null;
      if (timer !== null) window.clearTimeout(timer);
      for (const id of timers) window.clearTimeout(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, store, house.id, memberId]);

  // While the window is open, everything others wrote is read: say so (once per new line).
  const unread = unreadCount(lines, memberId, readAt);
  // The browser tab says how many lines wait (updated while the tab is visible: polling stops when it is hidden); the original title comes back at zero or on leaving.
  useEffect(() => {
    const base = document.title.replace(/^\((\d+|9\+)\) /, "");
    document.title = titleWithUnread(base, unread);
    return () => {
      document.title = base;
    };
  }, [unread]);
  useEffect(() => {
    if (open === null || !memberId || unread === 0) return;
    const newest = newestFromOthers(lines, memberId);
    if (!newest) return;
    queueMicrotask(() => setReadAt(newest));
    try {
      window.localStorage.setItem(readKey(house.id, memberId), newest);
    } catch {
      // Without storage the number simply comes back next visit.
    }
    // What this screen has shown, from the database's own clock, so a line that landed after the last poll stays unread.
    const shown = lines.reduce<string | null>((m, l) => (l.state || (m !== null && Date.parse(l.createdAt) <= Date.parse(m)) ? m : l.createdAt), null);
    void store.markChatSeen?.(house.id, shown ?? undefined).catch(() => undefined);
  }, [open, unread, lines, memberId, house.id, store]);

  const deliver = useCallback(async (line: ChatLine, about: string | null) => {
    if (!store.sendChat) return;
    try {
      const sent = await store.sendChat(house.id, about, line.text, line.id);
      announced.current.add(sent.id);
      setLines((old) => mergeLines(old, [sent]));
    } catch {
      setLines((old) => old.map((l) => (l.id === line.id ? { ...l, state: "failed" } : l)));
    }
  }, [store, house.id]);

  const send = useCallback((text: string, about: string | null) => {
    if (!memberId) return;
    const line: ChatLine = {
      id: globalThis.crypto.randomUUID(),
      roomKey: about ?? CHAT_HOUSE,
      memberId,
      text,
      createdAt: new Date().toISOString(),
      state: "sending",
    };
    announced.current.add(line.id);
    setLines((old) => [...old, line]);
    void deliver(line, about);
  }, [memberId, deliver]);

  const retry = useCallback((id: string) => {
    const line = lines.find((l) => l.id === id);
    if (!line) return;
    setLines((old) => old.map((l) => (l.id === id ? { ...l, state: "sending" } : l)));
    void deliver(line, line.roomKey === CHAT_HOUSE ? null : line.roomKey);
  }, [lines, deliver]);

  const discard = useCallback((id: string) => setLines((old) => old.filter((l) => l.id !== id)), []);
  const close = useCallback(() => setOpen(null), []);

  if (!enabled) return null;

  return (
    <>
      {popped.length > 0 && open === null ? (
        <div className={styles.stack} role="status" aria-live="polite">
          {popped.map((m) => (
            <button
              key={m.id}
              type="button"
              className={styles.card}
              onClick={() => {
                setPopped([]);
                setOpen(m.roomKey);
              }}
            >
              <span className={styles.who}>
                <i style={{ background: memberColor(house, m.memberId) }} aria-hidden="true" />
                <bdi>{m.roomKey === CHAT_HOUSE ? names.member(m.memberId) : t("chat.popWho", { name: names.member(m.memberId), room: names.roomByKey(m.roomKey) })}</bdi>
              </span>
              <span className={styles.text} dir="auto">{m.text}</span>
              <span className={styles.open}>{t("chat.popOpen")}</span>
            </button>
          ))}
        </div>
      ) : null}

      {open === null ? (
        <button type="button" className={styles.fab} onClick={() => { setPopped([]); setOpen(CHAT_HOUSE); }}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M4 5h16v11H9l-5 4z" />
          </svg>
          <span>{t("chat.button")}</span>
          {unread > 0 ? (
            <span className={styles.badge} aria-label={t("chat.unread", { n: unread })}>{unread > 9 ? "9+" : unread}</span>
          ) : null}
        </button>
      ) : (
        <RoomChat
          key={open}
          lines={lines}
          loaded={loaded}
          failed={failed}
          memberId={memberId}
          roomKey={open}
          seen={seenBy(lines, reads, memberId)}
          othersCount={house.members.length - 1}
          colorOf={(id) => memberColor(house, id)}
          roomName={names.roomByKey}
          memberName={names.member}
          onSend={send}
          onRetry={retry}
          onDiscard={discard}
          onClose={close}
        />
      )}
    </>
  );
}
