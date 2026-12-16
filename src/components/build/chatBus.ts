/**
 * What the chat pop-up (one per house screen) and the Edit tab (which holds
 * the chat window) tell each other: which room's chat is open, so it does not
 * pop up for a room already on screen, and a request to open one.
 */
let openRoom: string | null = null;
let pending: string | null = null;

export const OPEN_CHAT_EVENT = "hwl:open-chat";

export function setOpenChat(roomKey: string | null): void {
  openRoom = roomKey;
}

export function isChatOpen(roomKey: string): boolean {
  return openRoom === roomKey;
}

/** Asks for a room's chat to open, from anywhere; the Edit tab opens it (switching to that tab first if need be). */
export function requestChat(roomKey: string): void {
  pending = roomKey;
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: roomKey }));
}

/** The room asked for that the Edit tab has not opened yet, taken once. */
export function takePendingChat(): string | null {
  const key = pending;
  pending = null;
  return key;
}
