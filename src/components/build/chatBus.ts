/**
 * A request to open the house chat from anywhere on the house screen (a
 * right-click menu, the toolbar, a pop-up). The one listener is ChatHub.
 */
export const OPEN_CHAT_EVENT = "hwl:open-chat";

/** Asks for the house chat to open. `roomKey` tags new lines with that room (CHAT_HOUSE for none). */
export function requestChat(roomKey: string): void {
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: roomKey }));
}
