import { demoDescription, demoModelOutput } from "@/demo/description";
import { demoArabicNames, demoHouse, demoPinTextAr } from "@/demo/house";
import { bounds, centre } from "@/lib/geometry/rect";
import { translate } from "@/lib/i18n";
import { memberColor } from "@/lib/plan/colors";
import { agreement, alignedVersions } from "@/lib/plan/diff";
import { placeRooms } from "@/lib/plan/place";
import type { Locale, Pin, PinKind, Plan, Rect, Room } from "@/lib/plan/types";

/** One outline layer for `PlanView`'s `ghost` prop. */
export interface Ghost { plan: Plan; color: string; label: string }

export interface StageMemory {
  id: string;
  author: string;
  color: string;
  kind: PinKind;
  text: string;
  /** Path under /public for photo memories. */
  photo: string | null;
}

export interface StageRoom { name: string; centre: { x: number; y: number }; memories: StageMemory[] }

export interface StageData {
  plan: Plan;
  pins: Pin[];
  pinColors: Record<string, string>;
  /** An invisible outline around every version, so all layers share one frame. */
  frame: Ghost;
  versions: Ghost[];
  rooms: Record<string, StageRoom>;
  legend: { name: string; color: string }[];
  /** The room shown before the visitor picks one, and without script. */
  firstRoomKey: string;
  textLang: "ar" | "en";
}

export interface KitchenData {
  agree: number;
  total: number;
  /** Names of the relatives who put the kitchen somewhere else. */
  others: string;
  /** The hall alone, with every relative's kitchen as an outline. */
  plan: Plan;
  ghosts: Ghost[];
  left: { name: string; color: string }[];
  right: { name: string; color: string }[];
}

const EMPTY: Plan = { rooms: [], openings: [] };

/** English labels for the rooms the recorded model output names in Arabic. */
const MODEL_NAMES_EN: Record<string, string> = {
  "الصالة": "Hall",
  "المطبخ": "Kitchen",
  "الكرار": "Pantry",
  "الصالون": "Salon",
  "الحمام": "Bathroom",
  "أوضتي": "My room",
  "البلكونة": "Balcony",
  "أوضة العيال": "Children's room",
};

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function memberName(locale: Locale, memberId: string): string {
  const key = `landing.name_${memberId}`;
  const named = translate(locale, key);
  if (named !== key) return named;
  return demoHouse.members.find((m) => m.id === memberId)?.displayName ?? memberId;
}

export function roomName(locale: Locale, room: Room): string {
  return locale === "ar" ? (demoArabicNames[room.key] ?? room.name) : room.name;
}

/** Everything the landing page shows about the demo house, in one language. */
export function landingData(locale: Locale) {
  const versions = alignedVersions(demoHouse);
  const plans = versions.map((v) => v.plan);
  const aida = versions.find((v) => v.memberId === "aida") ?? versions[0]!;
  const all = bounds(plans.flatMap((p) => p.rooms));
  const frame: Ghost = {
    plan: { rooms: [{ key: "frame", name: "", kind: "other", ...all }], openings: [] },
    color: "transparent",
    label: "",
  };

  const rooms: Record<string, StageRoom> = {};
  for (const room of aida.plan.rooms) {
    rooms[room.key] = {
      name: roomName(locale, room),
      centre: centre(room),
      memories: demoHouse.pins
        .filter((p) => p.roomKey === room.key)
        .map((p) => ({
          id: p.id,
          author: memberName(locale, p.memberId),
          color: memberColor(demoHouse, p.memberId),
          kind: p.kind,
          text: locale === "ar" ? (demoPinTextAr[p.id] ?? p.text) : p.text,
          photo: p.kind === "photo" && p.mediaKey ? `/demo/${p.mediaKey}` : null,
        })),
    };
  }

  const kitchenKey = aida.plan.rooms.find((r) => r.kind === "kitchen")?.key ?? aida.plan.rooms[0]!.key;
  const hall = aida.plan.rooms.find((r) => r.kind === "hall") ?? aida.plan.rooms[0]!;
  const agreed = agreement(plans, kitchenKey);
  const reference = agreed.reference;
  const kitchens = versions.flatMap((v) => {
    const room = v.plan.rooms.find((r) => r.key === kitchenKey);
    if (!room) return [];
    const agrees = reference !== null && overlapArea(room, reference) >= (reference.w * reference.h) / 2;
    return [{ memberId: v.memberId, room, agrees }];
  });
  const person = (memberId: string) => ({ name: memberName(locale, memberId), color: memberColor(demoHouse, memberId) });
  const hallX = centre(hall).x;

  const stage: StageData = {
    plan: aida.plan,
    pins: demoHouse.pins.filter((p) => rooms[p.roomKey] !== undefined),
    pinColors: Object.fromEntries(demoHouse.pins.map((p) => [p.id, memberColor(demoHouse, p.memberId)])),
    frame,
    versions: versions.map((v) => ({
      plan: v.plan,
      color: memberColor(demoHouse, v.memberId),
      label: translate(locale, "landing.versionOf", { name: memberName(locale, v.memberId) }),
    })),
    rooms,
    legend: versions.map((v) => person(v.memberId)),
    firstRoomKey: kitchenKey,
    textLang: locale === "ar" ? "ar" : "en",
  };

  const kitchen: KitchenData = {
    agree: agreed.agree,
    total: agreed.total,
    others: kitchens.filter((k) => !k.agrees).map((k) => memberName(locale, k.memberId)).join(translate(locale, "landing.and")),
    plan: {
      rooms: [hall],
      openings: aida.plan.openings.filter((o) => o.type === "entrance" && o.a === hall.key),
    },
    ghosts: kitchens.map((k) => ({
      plan: { rooms: [k.room], openings: [] },
      color: memberColor(demoHouse, k.memberId),
      label: translate(locale, "landing.kitchenOf", { name: memberName(locale, k.memberId) }),
    })),
    left: kitchens.filter((k) => centre(k.room).x < hallX).map((k) => person(k.memberId)),
    right: kitchens.filter((k) => centre(k.room).x >= hallX).map((k) => person(k.memberId)),
  };

  const drawn = placeRooms(demoModelOutput).plan;
  const drawnNames: Record<string, string> = Object.fromEntries(
    drawn.rooms.map((r) => [r.key, locale === "ar" ? r.name : (MODEL_NAMES_EN[r.name] ?? r.name)]),
  );

  const entrance = { x: hall.x + hall.w / 2, y: hall.y + hall.h - 1 };
  const door = {
    plan: aida.plan,
    hallKey: hall.key,
    hallName: roomName(locale, hall),
    marker: entrance,
    total: aida.plan.rooms.length,
    memory: rooms[hall.key]?.memories[0] ?? null,
  };

  return { stage, kitchen, description: demoDescription, drawn, drawnNames, door, empty: EMPTY };
}
