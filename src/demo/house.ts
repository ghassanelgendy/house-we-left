/**
 * The demo house. Everything here is invented: no real family, no real
 * address. Teta Aida's house, a ground-floor flat in Alexandria, sold in 2009 and
 * demolished, as five relatives remember it.
 *
 * All five versions share one set of room keys, and the hall never moves, so
 * the entrance sits at the same point in every version.
 */
import { segmentOffset, sharedWall } from "../lib/geometry/rect.ts";
import type {
  House, Member, Opening, Pin, Plan, PlanVersion, Room, RoomKind, Wall,
} from "../lib/plan/types.ts";

export const DEMO_HOUSE_ID = "demo";

const HALL = "hall-teta";
const LIVING = "living-teta";
const KITCHEN = "kitchen-teta";
const BEDROOM = "bedroom-teta";
const CHILDREN = "children-teta";
const BATHROOM = "bathroom-teta";
const BALCONY = "balcony-teta";
const PANTRY = "pantry-teta";

const ROOM_INFO: Record<string, { name: string; kind: RoomKind }> = {
  [HALL]: { name: "Entrance hall", kind: "hall" },
  [LIVING]: { name: "The salon", kind: "living" },
  [KITCHEN]: { name: "Kitchen", kind: "kitchen" },
  [BEDROOM]: { name: "Teta's bedroom", kind: "bedroom" },
  [CHILDREN]: { name: "The children's room", kind: "bedroom" },
  [BATHROOM]: { name: "Bathroom", kind: "bathroom" },
  [BALCONY]: { name: "Balcony", kind: "balcony" },
  [PANTRY]: { name: "Pantry", kind: "storage" },
};

/** Arabic room names, by room key. */
export const demoArabicNames: Record<string, string> = {
  [HALL]: "الصالة",
  [LIVING]: "الصالون",
  [KITCHEN]: "المطبخ",
  [BEDROOM]: "أوضة تيتا",
  [CHILDREN]: "أوضة العيال",
  [BATHROOM]: "الحمام",
  [BALCONY]: "البلكونة",
  [PANTRY]: "الكرار",
};

/** Arabic display names for the relatives, by member id. */
export const demoMemberNamesAr: Record<string, string> = {
  mona: "منى",
  karim: "كريم",
  aida: "تيتا عايدة",
  hany: "خالو هاني",
  laila: "ليلى",
};

/** The house title in Arabic. */
export const demoTitleAr = "بيت تيتا عايدة";

function room(key: string, x: number, y: number, w: number, h: number): Room {
  return { key, ...ROOM_INFO[key]!, x, y, w, h };
}

/** A door in the middle of the wall two rooms share. Throws when they do not touch. */
function door(rooms: Room[], a: string, b: string): Opening {
  const ra = rooms.find((r) => r.key === a);
  const rb = rooms.find((r) => r.key === b);
  const seg = ra && rb ? sharedWall(ra, rb) : null;
  if (!ra || !seg) throw new Error(`Demo rooms "${a}" and "${b}" share no wall.`);
  const short = (key: string) => key.replace("-teta", "");
  return {
    id: `door-${short(a)}-${short(b)}`, type: "door", a, b,
    wall: seg.wall, offset: segmentOffset(ra, seg),
  };
}

function windowOn(a: string, wall: Wall, offset: number): Opening {
  return { id: `window-${a.replace("-teta", "")}-${wall}`, type: "window", a, b: null, wall, offset };
}

const ENTRANCE: Opening = {
  id: "entrance", type: "entrance", a: HALL, b: null, wall: "s", offset: 0.5,
};

function plan(rooms: Room[], doors: [string, string][], windows: Opening[]): Plan {
  return { rooms, openings: [ENTRANCE, ...doors.map(([a, b]) => door(rooms, a, b)), ...windows] };
}

/* The hall is x 5..9, y 6..12 in every version; the front door is at (7, 12). */
const hall = () => room(HALL, 5, 6, 4, 6);

/** Mona's version, the base: kitchen left of the hall, balcony off Teta's bedroom. */
function monaRooms(): Room[] {
  return [
    hall(),
    room(KITCHEN, 1, 6, 4, 4),
    room(LIVING, 9, 6, 5, 6),
    room(BATHROOM, 6, 3, 2, 3),
    room(BEDROOM, 1, 2, 5, 4),
    room(CHILDREN, 8, 1, 5, 5),
    room(BALCONY, 1, 0, 4, 2),
  ];
}

const BASE_DOORS: [string, string][] = [
  [HALL, KITCHEN], [HALL, LIVING], [HALL, BATHROOM], [HALL, BEDROOM], [HALL, CHILDREN],
];

const monaPlan = plan(
  monaRooms(),
  [...BASE_DOORS, [BEDROOM, BALCONY]],
  [windowOn(KITCHEN, "w", 0.5), windowOn(LIVING, "s", 0.5), windowOn(CHILDREN, "n", 0.5)],
);

/** Karim: the kitchen and the salon swap sides of the hall. */
const karimPlan = plan(
  [
    hall(),
    room(KITCHEN, 9, 6, 4, 4),
    room(LIVING, 0, 6, 5, 6),
    room(BATHROOM, 6, 3, 2, 3),
    room(BEDROOM, 1, 2, 5, 4),
    room(CHILDREN, 8, 1, 5, 5),
    room(BALCONY, 1, 0, 4, 2),
  ],
  [...BASE_DOORS, [BEDROOM, BALCONY]],
  [windowOn(KITCHEN, "e", 0.5), windowOn(LIVING, "s", 0.5), windowOn(CHILDREN, "n", 0.5)],
);

/** Teta Aida: Mona's layout plus the pantry under the kitchen that only she remembers. */
const aidaPlan = plan(
  [...monaRooms(), room(PANTRY, 1, 10, 2, 2)],
  [...BASE_DOORS, [BEDROOM, BALCONY], [KITCHEN, PANTRY]],
  [windowOn(KITCHEN, "w", 0.5), windowOn(LIVING, "s", 0.5), windowOn(CHILDREN, "n", 0.5)],
);

/** Uncle Hany: the balcony opens off the salon, on the street side. */
const hanyPlan = plan(
  [...monaRooms().filter((r) => r.key !== BALCONY), room(BALCONY, 10, 12, 4, 2)],
  [...BASE_DOORS, [LIVING, BALCONY]],
  [windowOn(KITCHEN, "w", 0.5), windowOn(BEDROOM, "n", 0.5), windowOn(CHILDREN, "n", 0.5)],
);

/** Laila: a far bigger children's room, a squeezed bathroom, kitchen on Karim's side. */
const lailaPlan = plan(
  [
    hall(),
    room(KITCHEN, 9, 6, 4, 4),
    room(LIVING, 0, 6, 5, 6),
    room(BATHROOM, 5, 4, 2, 2),
    room(BEDROOM, 1, 2, 4, 4),
    room(CHILDREN, 7, 0, 7, 6),
    room(BALCONY, 1, 0, 4, 2),
  ],
  [
    [HALL, KITCHEN], [HALL, LIVING], [HALL, BATHROOM], [HALL, CHILDREN],
    [LIVING, BEDROOM], [BEDROOM, BALCONY],
  ],
  [windowOn(KITCHEN, "e", 0.5), windowOn(LIVING, "s", 0.5), windowOn(CHILDREN, "n", 0.5)],
);

const members: Member[] = [
  { id: "mona", displayName: "Mona", role: "owner" },
  { id: "karim", displayName: "Karim", role: "contributor" },
  { id: "aida", displayName: "Teta Aida", role: "contributor" },
  { id: "hany", displayName: "Uncle Hany", role: "contributor" },
  { id: "laila", displayName: "Laila", role: "contributor" },
];

const versions: PlanVersion[] = [
  { id: "v-mona", memberId: "mona", source: "manual", plan: monaPlan, updatedAt: "2026-01-10T18:20:00.000Z" },
  { id: "v-karim", memberId: "karim", source: "manual", plan: karimPlan, updatedAt: "2026-01-12T20:05:00.000Z" },
  { id: "v-aida", memberId: "aida", source: "manual", plan: aidaPlan, updatedAt: "2026-01-16T10:40:00.000Z" },
  { id: "v-hany", memberId: "hany", source: "manual", plan: hanyPlan, updatedAt: "2026-01-18T21:15:00.000Z" },
  { id: "v-laila", memberId: "laila", source: "manual", plan: lailaPlan, updatedAt: "2026-01-23T16:30:00.000Z" },
];

/**
 * Every media file the demo refers to. A memory whose recording
 * is "pending" is shown as a written one; `npm run add-voices` switches a
 * supplied recording on, and that memory becomes a voice note.
 */
export const demoMedia: Record<string, { status: "ready" | "pending" }> = {
  "audio/aida-kitchen.m4a": { status: "pending" },
  "audio/aida-pantry.m4a": { status: "pending" },
  "audio/hany-salon.m4a": { status: "pending" },
  "audio/karim-children.m4a": { status: "pending" },
  "audio/aida-bedroom.m4a": { status: "pending" },
  "audio/laila-hall.m4a": { status: "pending" },
  "photos/coffee-pot.svg": { status: "ready" },
  "photos/salon-radio.svg": { status: "ready" },
  "photos/balcony-shutters.svg": { status: "ready" },
};

function voice(
  id: string, roomKey: string, memberId: string, u: number, v: number,
  durationSec: number, createdAt: string, text: string,
): Pin {
  const mediaKey = `audio/${id.replace("p-", "")}.m4a`;
  if (demoMedia[mediaKey]?.status !== "ready") return note(id, roomKey, memberId, u, v, createdAt, text);
  return {
    id, roomKey, u, v, memberId, kind: "voice", text,
    mediaKey, mediaType: "audio/mp4", durationSec, consent: true, createdAt,
  };
}

function photo(
  id: string, roomKey: string, memberId: string, u: number, v: number,
  file: string, createdAt: string, text: string,
): Pin {
  return {
    id, roomKey, u, v, memberId, kind: "photo", text,
    mediaKey: `photos/${file}.svg`, mediaType: "image/svg+xml", consent: false, createdAt,
  };
}

function note(
  id: string, roomKey: string, memberId: string, u: number, v: number,
  createdAt: string, text: string,
): Pin {
  return { id, roomKey, u, v, memberId, kind: "text", text, consent: false, createdAt };
}

const pins: Pin[] = [
  voice("p-aida-kitchen", KITCHEN, "aida", 0.3, 0.35, 21, "2026-01-16T10:55:00.000Z",
    "I ground the cardamom myself, three pods for every spoon of coffee. Your grandfather could tell from the stairs whether I had started the pot."),
  note("p-mona-kitchen", KITCHEN, "mona", 0.7, 0.6, "2026-01-11T19:02:00.000Z",
    "The small table against the wall was mine after school. Teta shelled peas at one end and I did my sums at the other, and she checked them without looking up."),
  photo("p-hany-kitchen", KITCHEN, "hany", 0.5, 0.15, "coffee-pot", "2026-01-19T08:30:00.000Z",
    "The brass kanaka with the bent handle. It lived on the back burner and nobody else was allowed to wash it."),
  voice("p-aida-pantry", PANTRY, "aida", 0.5, 0.5, 18, "2026-01-16T11:10:00.000Z",
    "The pantry had no window, so it stayed cool even in August. Apricot jam on the top shelf, the tin of ghee below it, and the key in my apron pocket."),
  voice("p-hany-salon", LIVING, "hany", 0.75, 0.3, 24, "2026-01-18T21:40:00.000Z",
    "The radio stood on the shelf beside the window. On the first Thursday of the month Baba turned it up for Umm Kulthum and we were not allowed to speak until she finished."),
  photo("p-karim-salon", LIVING, "karim", 0.8, 0.2, "salon-radio", "2026-01-13T17:45:00.000Z",
    "The radio shelf. The dial stuck halfway, so you had to tap the side twice before any station came in."),
  note("p-mona-salon", LIVING, "mona", 0.3, 0.7, "2026-02-02T20:10:00.000Z",
    "The good sofa kept its plastic cover until I was twelve. In summer it stuck to the backs of your legs and made a sound when you stood up."),
  voice("p-karim-children", CHILDREN, "karim", 0.35, 0.4, 16, "2026-01-12T20:30:00.000Z",
    "Two beds pushed together for four cousins. We slept across them sideways, and whoever got the crack in the middle complained all night."),
  note("p-laila-children", CHILDREN, "laila", 0.65, 0.65, "2026-01-23T16:50:00.000Z",
    "I was the smallest, so to me this room was enormous. I learned to ride a tricycle between the beds and the wardrobe."),
  photo("p-mona-balcony", BALCONY, "mona", 0.5, 0.4, "balcony-shutters", "2026-01-11T19:20:00.000Z",
    "The green shutters. The left one never closed all the way, and at siesta it laid a stripe of light across the floor."),
  note("p-hany-balcony", BALCONY, "hany", 0.25, 0.6, "2026-01-19T08:45:00.000Z",
    "Mama lowered a basket on a rope to the vegetable seller and argued about the price from up there. I still say the balcony was off the salon."),
  voice("p-aida-bedroom", BEDROOM, "aida", 0.6, 0.4, 19, "2026-02-07T09:15:00.000Z",
    "My sewing machine stood under the window, a black one with a foot pedal. I made every Eid dress on it, and the curtains too."),
  voice("p-laila-hall", HALL, "laila", 0.5, 0.75, 12, "2026-02-14T15:05:00.000Z",
    "The hall tiles were black and white, like a chessboard. I hopped to the kitchen on the white ones only."),
  note("p-karim-bathroom", BATHROOM, "karim", 0.5, 0.5, "2026-03-01T18:25:00.000Z",
    "The water heater needed a match and ten minutes of patience. Teta lit it at dawn on Fridays so all of us could bathe before prayers."),
];

/** Arabic text for each pin, by pin id. */
export const demoPinTextAr: Record<string, string> = {
  "p-aida-kitchen":
    "كنت بطحن الحبهان بإيدي، تلات حبات على كل معلقة بن. جدكم كان يعرف من على السلم إذا كنت حطيت الكنكة على النار ولا لسه.",
  "p-mona-kitchen":
    "الترابيزة الصغيرة اللي جنب الحيطة كانت بتاعتي بعد المدرسة. تيتا تفصص البسلة من ناحية وأنا أحل الحساب من الناحية التانية، وتراجعه لي من غير ما ترفع عينها.",
  "p-hany-kitchen":
    "الكنكة النحاس أم إيد معووجة. مكانها كان على العين اللي ورا، ومحدش غير ماما كان مسموح له يغسلها.",
  "p-aida-pantry":
    "الكرار ماكانش فيه شباك، فكان يفضل طراوة حتى في أغسطس. مربى المشمش على الرف اللي فوق، وصفيحة السمنة تحتها، والمفتاح في جيب المريلة.",
  "p-hany-salon":
    "الراديو كان على الرف اللي جنب الشباك. أول خميس في الشهر بابا يعلي الصوت على أم كلثوم، وممنوع حد فينا يتكلم لحد ما تخلص.",
  "p-karim-salon":
    "رف الراديو. المؤشر كان بيعلق في النص، ولازم تخبط على جنبه مرتين عشان أي محطة تيجي.",
  "p-mona-salon":
    "الكنبة الكويسة فضلت بالكيس البلاستيك بتاعها لحد ما بقى عندي اتناشر سنة. في الصيف كانت تلزق في رجلينا من ورا وتطلع صوت وإحنا بنقوم.",
  "p-karim-children":
    "سريرين لازقين في بعض لأربع ولاد عم. كنا ننام عليهم بالعرض، واللي ييجي نصيبه في الفتحة اللي في النص يفضل يشتكي طول الليل.",
  "p-laila-children":
    "أنا كنت أصغر واحدة، فالأوضة دي كانت في عيني واسعة قوي. اتعلمت أسوق العجلة أم تلات عجلات بين السراير والدولاب.",
  "p-mona-balcony":
    "الشيش الأخضر. الضلفة الشمال عمرها ما قفلت للآخر، وساعة القيلولة كانت ترمي خط نور على البلاط.",
  "p-hany-balcony":
    "ماما كانت تنزل السبت بالحبل لبتاع الخضار وتفاصل معاه من فوق. وأنا لسه مصمم إن البلكونة كانت على الصالون.",
  "p-aida-bedroom":
    "مكنة الخياطة بتاعتي كانت تحت الشباك، سودا بدواسة. فصلت عليها كل فساتين العيد، والستاير كمان.",
  "p-laila-hall":
    "بلاط الصالة كان أبيض وأسود زي رقعة الشطرنج. كنت أنط لحد المطبخ على الأبيض بس.",
  "p-karim-bathroom":
    "السخان كان عايز عود كبريت وعشر دقايق صبر. تيتا كانت تولعه الفجر يوم الجمعة عشان كلنا نلحق نستحمى قبل الصلاة.",
};

export const demoHouse: House = {
  id: DEMO_HOUSE_ID,
  title: "Teta Aida's house",
  locale: "en",
  members,
  versions,
  pins,
  createdAt: "2026-01-10T18:00:00.000Z",
  updatedAt: "2026-03-01T18:25:00.000Z",
};
