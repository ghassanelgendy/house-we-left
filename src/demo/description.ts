/**
 * "How this plan started": Teta Aida describing her flat from the front door,
 * and a room graph for that description written by hand in the exact shape
 * the model returns (no model call produced it). The demo runs it through the
 * real placer; no model is called. Replace it with a real Nova Lite response
 * once Bedrock answers on the account, and relabel the UI then.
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

/** Hand-written room graph for `demoDescription.ar`, in the model's output shape. */
export const demoModelOutput: RoomGraph = {
  language: "ar",
  entranceRoomId: "r1",
  rooms: [
    { id: "r1", name: "الصالة", kind: "hall", size: "medium", shape: "long" },
    { id: "r2", name: "المطبخ", kind: "kitchen", size: "medium", shape: "square" },
    { id: "r3", name: "الكرار", kind: "storage", size: "tiny", shape: "square" },
    { id: "r4", name: "الصالون", kind: "living", size: "large", shape: "square" },
    { id: "r5", name: "الحمام", kind: "bathroom", size: "tiny", shape: "long" },
    { id: "r6", name: "أوضتي", kind: "bedroom", size: "medium", shape: "square" },
    { id: "r7", name: "البلكونة", kind: "balcony", size: "tiny", shape: "wide" },
    { id: "r8", name: "أوضة العيال", kind: "bedroom", size: "medium", shape: "square" },
  ],
  relations: [
    { from: "r1", to: "r2", direction: "left", connects: "door", evidence: "على شمالك المطبخ" },
    { from: "r1", to: "r4", direction: "right", connects: "door", evidence: "على يمينك الصالون الكبير" },
    { from: "r1", to: "r5", direction: "ahead", connects: "door", evidence: "وفي آخر الصالة قدامك الحمام" },
    { from: "r2", to: "r3", direction: "left", connects: "door", evidence: "ومن جوه المطبخ على الشمال الكرار الصغير" },
    { from: "r5", to: "r6", direction: "left", connects: "unknown", evidence: "على شماله أوضتي" },
    { from: "r5", to: "r8", direction: "right", connects: "unknown", evidence: "وعلى يمينه أوضة العيال" },
    { from: "r6", to: "r7", direction: "unknown", connects: "door", evidence: "أوضتي وفيها البلكونة" },
  ],
  unclear: ["Which wall of the bedroom the balcony is on."],
};
