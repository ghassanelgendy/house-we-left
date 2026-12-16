import type { Dict } from "../index.ts";

/** The chat inside a room. */
export const chat: Dict = {
  en: {
    title: "Chat: {room}",
    close: "Close",
    linesLabel: "Messages",
    loading: "Loading…",
    empty: "No messages yet. Say what you remember about this room.",
    you: "You",
    placeholder: "Write a message",
    send: "Send",
    failed: "Couldn’t reach the chat. Trying again.",
    open: "Chat about this room",
    popWho: "{name} in {room}",
    popOpen: "Open the chat",
  },
  ar: {
    title: "دردشة: {room}",
    close: "إغلاق",
    linesLabel: "الرسائل",
    loading: "جارٍ التحميل…",
    empty: "لا رسائل بعد. اكتب ما تتذكّره عن هذه الغرفة.",
    you: "أنت",
    placeholder: "اكتب رسالة",
    send: "إرسال",
    failed: "تعذّر الوصول إلى الدردشة. نعيد المحاولة.",
    open: "دردشة عن هذه الغرفة",
    popWho: "{name} في {room}",
    popOpen: "افتح الدردشة",
  },
};
