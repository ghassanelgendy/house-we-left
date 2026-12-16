/**
 * What the chat pop-up (one per house screen) and the Edit tab (which holds
 * the chat window) tell each other: whether the chat window is open, so a
 * pop-up does not repeat what is on screen, and a request to open it.
 */
let open = false;
let pending: string | null = null;

export const OPEN_CHAT_EVENT = "hwl:open-chat";

export function setOpenChat(isOpen: boolean): void {
  open = isOpen;
}

export function isChatOpen(): boolean {
  return open;
}

/** Asks for the house chat to open, from anywhere. `roomKey` tags new lines with that room (CHAT_HOUSE for none). */
export function requestChat(roomKey: string): void {
  pending = roomKey;
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: roomKey }));
}

/** The request the Edit tab has not opened yet, taken once. */
export function takePendingChat(): string | null {
  const key = pending;
  pending = null;
  return key;
}
