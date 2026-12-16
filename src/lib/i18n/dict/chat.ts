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
    whyLocal: "Chat works in a shared house. Sign in, then invite relatives from Share.",
    whyAlone: "Nobody else is in this house yet. Invite relatives from Share to chat.",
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
    whyLocal: "الدردشة تعمل في بيت مشترك. سجّل الدخول ثم ادعُ أقاربك من «مشاركة».",
    whyAlone: "لا أحد غيرك في هذا البيت بعد. ادعُ أقاربك من «مشاركة» لتدردشوا.",
    popOpen: "افتح الدردشة",
  },
};
