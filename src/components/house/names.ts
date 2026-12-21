import { useMemo } from "react";
import { translate } from "@/lib/i18n";
import type { House, Locale, Pin, Room } from "@/lib/plan/types";
import { listSeparator } from "@/lib/i18n/locales";

/** Arabic wording for content that is stored in one language (the demo house). */
export interface Localize {
  /** The house title. */
  title?: string;
  /** By room key. */
  roomName?: Record<string, string>;
  /** By member id. */
  memberName?: Record<string, string>;
  /** By pin id. */
  pinText?: Record<string, string>;
}

export interface Names {
  /** The room's name for this reader. */
  room: (room: Room) => string;
  /** The same by key, looking the room up in every version; the key itself when nobody drew it. */
  roomByKey: (key: string) => string;
  member: (memberId: string) => string;
  pinText: (pin: Pin) => string;
  /** Display names to hand to `questionsFromDiff`; undefined when nothing is replaced. */
  overrides: { room?: Record<string, string>; member?: Record<string, string> } | undefined;
}

/** Names as this reader should see them: the Arabic wording applies only in Arabic. */
export function useNames(house: House, locale: Locale, localize?: Localize): Names {
  return useMemo(() => {
    const given = locale === "ar" ? localize : undefined;
    const room = (r: Room) => given?.roomName?.[r.key] || r.name;
    return {
      room,
      roomByKey: (key) => {
        for (const version of house.versions) {
          const found = version.plan.rooms.find((r) => r.key === key);
          if (found) return room(found);
        }
        return given?.roomName?.[key] ?? key;
      },
      member: (memberId) =>
        given?.memberName?.[memberId] ||
        house.members.find((m) => m.id === memberId)?.displayName ||
        translate(locale, "walk.unknownMember"),
      pinText: (pin) => given?.pinText?.[pin.id] || pin.text,
      overrides: given ? { room: given.roomName, member: given.memberName } : undefined,
    };
  }, [house, locale, localize]);
}

/** Set by HouseScreen so a view can mark its own content as the panel of the selected tab. */
export interface PanelProps {
  id: string;
  role: "tabpanel";
  "aria-labelledby": string;
}

/** Wraps a name in Unicode isolates, so it keeps its own direction inside a sentence. */
export function isolate(text: string): string {
  return `⁨${text}⁩`;
}

/** "Mona, Karim and Laila" in the reader's language. */
export function listNames(locale: Locale, items: string[]): string {
  const isolated = items.map(isolate);
  try {
    return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(isolated);
  } catch {
    return isolated.join(listSeparator(locale));
  }
}
