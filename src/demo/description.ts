/**
 * "How this plan started": Teta Aida describing her flat from the front door,
 * and a room graph for that description recorded from Amazon Nova Lite
 * (`amazon.nova-lite-v1:0` in `eu-north-1`). The demo runs it through the
 * real placer; no model is called on the demo page.
 */
import type { RoomGraph } from "../lib/plan/types.ts";

const S1 = "أول ما تدخل من باب الشقة تلاقي الصالة قدامك، طويلة شوية.";
const S2 = "على شمالك المطبخ، ومن جوه المطبخ على الشمال الكرار الصغير اللي كنت بشيل فيه المربى والسمنة.";
const S3 = "على يمينك الصالون الكبير بتاع الضيوف.";
const S4 = "وفي آخر الصالة قدامك الحمام، على شماله أوضتي وفيها البلكونة، وعلى يمينه أوضة العيال.";

export const demoDescription: { ar: string; en: string } = {
  ar: [S1, S2, S3, S4].join(" "),
  en: [
    "As soon as you come in through the flat door, the hall is in front of you, a bit long.",
    "On your left is the kitchen, and inside the kitchen, on the left, the little pantry where I kept the jam and the ghee.",
    "On your right is the big salon for guests.",
    "At the end of the hall, straight ahead, is the bathroom; to its left is my room, with the balcony, and to its right the children's room.",
  ].join(" "),
};

/** Recorded `amazon.nova-lite-v1:0` room graph for `demoDescription.ar`. */
export const demoModelOutput: RoomGraph = {
  language: "ar",
  entranceRoomId: "r1",
  rooms: [
    { id: "r1", name: "صالة", kind: "living", size: "unknown", shape: "long" },
    { id: "r2", name: "مطبخ", kind: "kitchen", size: "unknown", shape: "unknown" },
    { id: "r3", name: "كرار صغير", kind: "storage", size: "unknown", shape: "unknown" },
    { id: "r4", name: "صالون كبير", kind: "other", size: "unknown", shape: "unknown" },
    { id: "r5", name: "حمام", kind: "bathroom", size: "unknown", shape: "unknown" },
    { id: "r6", name: "أوضتي", kind: "bedroom", size: "unknown", shape: "unknown" },
    { id: "r7", name: "أوضة العيال", kind: "bedroom", size: "unknown", shape: "unknown" },
  ],
  relations: [
    { from: "r1", to: "r2", direction: "left", connects: "unknown", evidence: "على شمالك المطبخ" },
    { from: "r2", to: "r3", direction: "left", connects: "unknown", evidence: "ومن جوه المطبخ على الشمال الكرار الصغير" },
    { from: "r1", to: "r4", direction: "right", connects: "unknown", evidence: "على يمينك الصالون الكبير بتاع الضيوف" },
    { from: "r1", to: "r5", direction: "ahead", connects: "unknown", evidence: "وفي آخر الصالة قدامك الحمام" },
    { from: "r5", to: "r6", direction: "left", connects: "unknown", evidence: "على شماله أوضتي وفيها البلكونة" },
    { from: "r5", to: "r7", direction: "right", connects: "unknown", evidence: "وعلى يمينه أوضة العيال" },
  ],
  unclear: [],
};
