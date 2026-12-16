"use client";

import { useEffect, useRef, useState } from "react";
import { useNames } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { memberColor } from "@/lib/plan/colors";
import { CHAT_HOUSE } from "@/lib/plan/types";
import type { ChatMessage, House, Locale } from "@/lib/plan/types";
import type { HouseStore } from "@/lib/store/types";
import { isChatOpen, requestChat } from "./chatBus";
import styles from "./ChatPop.module.css";

const POLL_MS = 5000;
const SHOW_MS = 9000;
const MAX_SHOWN = 3;

/**
 * Tells the visitor when someone else writes in a room's chat: a small card
 * with who, where and the first words, that opens that chat when pressed.
 * Lives on the whole house screen, so it works from any tab. It listens to
 * every room at once, ignores the visitor's own lines and a room whose chat
 * is already open, and only announces lines written after it started.
 */
export function ChatPop({ house, store, memberId, locale }: {
  house: House;
  store: HouseStore;
  memberId: string | null;
  locale: Locale;
}) {
  const t = useT();
  const names = useNames(house, locale);
  const [shown, setShown] = useState<ChatMessage[]>([]);
  const cursor = useRef<string | null>(null);

  const enabled = typeof store.listChat === "function" && memberId !== null && house.members.length > 1;
  useEffect(() => {
    if (!enabled || !store.listChat) return;
    let live = true;
    const timers = new Set<number>();
    const poll = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const got = await store.listChat!(house.id, null, cursor.current ?? undefined);
        if (!live || got.length === 0) return;
        const first = cursor.current === null;
        cursor.current = got[got.length - 1]!.createdAt;
        // The first answer only sets the starting point: what was said before is not news.
        if (first) return;
        const fresh = got.filter((m) => m.memberId !== memberId && !isChatOpen());
        if (fresh.length === 0) return;
        setShown((old) => [...old, ...fresh.filter((m) => !old.some((o) => o.id === m.id))].slice(-MAX_SHOWN));
        for (const m of fresh) {
          const timer = window.setTimeout(() => {
            timers.delete(timer);
            setShown((old) => old.filter((o) => o.id !== m.id));
          }, SHOW_MS);
          timers.add(timer);
        }
      } catch {
        // A missed poll is only a later pop-up.
      }
    };
    void poll();
    const every = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      live = false;
      window.clearInterval(every);
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [enabled, store, house.id, memberId]);

  if (!enabled || shown.length === 0) return null;
  return (
    <div className={styles.stack} role="status" aria-live="polite">
      {shown.map((m) => (
        <button
          key={m.id}
          type="button"
          className={styles.card}
          onClick={() => {
            setShown((old) => old.filter((o) => o.id !== m.id));
            requestChat(m.roomKey);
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
  );
}
