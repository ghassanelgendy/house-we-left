import type { Dict } from "../index.ts";

export const layers: Dict = {
  en: {
    q_sides: "{a} and {b} remember {room} on different sides of {anchor}. Where was it for you?",
    q_only: "Only {a} remembers {room}. Do you remember it?",
    q_size: "{a} remembers {room} much bigger than {b} does. How big was it for you?",
  },
  // Room names are free text of unknown gender, so the Arabic refers back to
  // the room as "هذا المكان" and avoids verbs that agree with the members.
  ar: {
    q_sides: "{room}: في ذاكرة {a} وفي ذاكرة {b} يقع هذا المكان في جهتين مختلفتين من {anchor}. أين تتذكّره أنت؟",
    q_only: "{room}: لا أحد غير {a} يتذكّر هذا المكان. هل تتذكّره أنت؟",
    q_size: "{room}: في ذاكرة {a} هذا المكان أكبر بكثير ممّا هو في ذاكرة {b}. كم كان حجمه في ذاكرتك؟",
  },
};
