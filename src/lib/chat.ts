import type { ChatMessage } from "./plan/types.ts";

/** A line as the chat window shows it: sent, on its way, or failed. */
export type ChatLine = ChatMessage & { state?: "sending" | "failed" };

/** When one member last looked at the chat. */
export interface ChatRead { memberId: string; readAt: string }

const time = (iso: string) => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
};

/**
 * Adds what the server sent to the lines on screen. A line already there
 * (same id) is replaced, which is how a line on its way becomes a sent one;
 * nothing is ever listed twice. Lines the server sent keep the server's order.
 */
export function mergeLines(old: ChatLine[], incoming: ChatMessage[]): ChatLine[] {
  if (incoming.length === 0) return old;
  const byId = new Map(incoming.map((m) => [m.id, m]));
  const merged = old.map((line): ChatLine => byId.get(line.id) ?? line);
  const have = new Set(old.map((l) => l.id));
  const fresh = incoming.filter((m) => !have.has(m.id));
  if (fresh.length === 0) return merged;
  // Lines still on their way stay at the end, after whatever arrived meanwhile.
  const settled = merged.filter((l) => !l.state);
  const waiting = merged.filter((l) => l.state);
  return [...settled, ...fresh, ...waiting];
}

/** How many lines by other people are newer than `readAt` (everything, when never read). */
export function unreadCount(lines: ChatLine[], me: string | null, readAt: string | null): number {
  const since = readAt === null ? -1 : time(readAt);
  return lines.filter((l) => l.memberId !== me && !l.state && time(l.createdAt) > since).length;
}

/**
 * Who has seen the visitor's newest sent line: the members who looked at the
 * chat after it was written. Null when the visitor has sent nothing yet.
 */
export function seenBy(lines: ChatLine[], reads: ChatRead[], me: string | null): { lineId: string; memberIds: string[] } | null {
  let mine: ChatLine | undefined;
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (l && l.memberId === me && !l.state) {
      mine = l;
      break;
    }
  }
  if (!mine) return null;
  const sent = time(mine.createdAt);
  const memberIds = reads.filter((r) => r.memberId !== me && time(r.readAt) >= sent).map((r) => r.memberId);
  return { lineId: mine.id, memberIds };
}

/** The newest `createdAt` among lines by other people, or null. */
export function newestFromOthers(lines: ChatLine[], me: string | null): string | null {
  let best: string | null = null;
  for (const l of lines) {
    if (l.memberId !== me && !l.state && (best === null || time(l.createdAt) > time(best))) best = l.createdAt;
  }
  return best;
}

/** The page title with the unread count in front: "(3) Title", "(9+) Title", or the title itself at zero. */
export function titleWithUnread(base: string, unread: number): string {
  if (unread <= 0) return base;
  return `(${unread > 9 ? "9+" : unread}) ${base}`;
}
