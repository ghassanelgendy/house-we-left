"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { listNames, useNames } from "@/components/house/names";
import type { Localize } from "@/components/house/names";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { memoriesKey } from "@/components/plan/PlanView";
import { planToSvg } from "@/lib/plan/svg";
import type { House, Locale, Pin } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { printedVersion } from "./bundle";
import styles from "./keep.module.css";
import { intlTag, listSeparator } from "@/lib/i18n/locales";

export interface PrintSheetProps {
  houseId: string;
  mode: "demo" | "local" | "cloud";
  /** Whose version to print; the visitor's own (else the owner's) when omitted. */
  member?: string;
  /** The invite link shown under the QR code. */
  share: string | null;
  /** The QR code of `share`, as an SVG document made on the server. */
  qrSvg: string | null;
  localize?: Localize;
}

type Load =
  | { status: "loading" }
  | { status: "ready"; house: House; memberId: string | null }
  | { status: "missing" | "error" };

/** Where "Back to the house" goes. */
function houseHref(mode: PrintSheetProps["mode"], id: string): string {
  if (mode === "demo") return "/demo";
  return mode === "local" ? `/build/${encodeURIComponent(id)}` : `/h/${encodeURIComponent(id)}`;
}

/** One A4 page: title, plan, rooms with their memories, the date and an optional QR code. */
export function PrintSheet({ houseId, mode, member, share, qrSvg, localize }: PrintSheetProps) {
  const t = useT();
  const { locale } = useLocale();
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const store = getStore(mode);
        const house = await store.getHouse(houseId);
        if (!live) return;
        if (!house) return setLoad({ status: "missing" });
        const memberId = await store.currentMemberId(houseId).catch(() => null);
        if (live) setLoad({ status: "ready", house, memberId });
      } catch {
        if (live) setLoad({ status: "error" });
      }
    })();
    return () => {
      live = false;
    };
  }, [houseId, mode]);

  const bar = (
    <div className={styles.screenOnly}>
      <div className={styles.bar}>
        <Link className="back-chip" href={houseHref(mode, houseId)}>{t("keep.printBack")}</Link>
        <LanguageSwitch />
      </div>
      {load.status === "ready" ? (
        <div className={styles.printBar}>
          <button type="button" className="action" onClick={() => window.print()}>{t("keep.printButton")}</button>
          <p className={styles.status}>{t("keep.printHint")}</p>
        </div>
      ) : null}
    </div>
  );

  return (
    <main className={styles.printPage}>
      {/* The page box for the printer; kept here so it applies to this page only. */}
      <style>{"@page { size: A4 portrait; margin: 12mm; } @media print { html, body { background: #fff; } }"}</style>
      {bar}
      {load.status === "ready" ? (
        <Sheet house={load.house} memberId={member ?? load.memberId} locale={locale} share={share} qrSvg={qrSvg} localize={localize} />
      ) : (
        <div className={styles.sheet}>
          <h1 className={styles.sheetTitle}>{t("keep.printPage")}</h1>
          {load.status === "loading" ? (
            <p role="status">{t("keep.printLoading")}</p>
          ) : (
            <p role="alert">{t(load.status === "missing" ? "keep.printMissing" : "keep.printError")}</p>
          )}
        </div>
      )}
    </main>
  );
}

interface SheetProps {
  house: House;
  memberId: string | null;
  locale: Locale;
  share: string | null;
  qrSvg: string | null;
  localize?: Localize;
}

function Sheet({ house, memberId, locale, share, qrSvg, localize }: SheetProps) {
  const t = useT();
  const names = useNames(house, locale, localize);
  const version = printedVersion(house, memberId);
  const plan = useMemo(() => version?.plan ?? { rooms: [], openings: [] }, [version]);
  const title = (locale === "ar" && localize?.title) || house.title;
  const svg = useMemo(
    () => planToSvg(plan, {
      locale,
      labels: Object.fromEntries(plan.rooms.map((r) => [r.key, names.room(r)])),
    }),
    [plan, locale, names],
  );
  // The sheet mounts only in the browser, after the house is read, so the date is the reader's own.
  const today = new Date().toLocaleDateString(intlTag(locale), { day: "numeric", month: "long", year: "numeric" });

  const rooms = plan.rooms.map((room) => {
    const pins = house.pins.filter((p) => p.roomKey === room.key);
    const people = [...new Set(pins.map((p) => p.memberId))].map((id) => names.member(id));
    const count = t(memoriesKey(pins.length), { count: pins.length });
    return {
      key: room.key,
      name: names.room(room),
      line: people.length > 0 ? `${count}${listSeparator(locale)}${t("keep.fromNames", { names: listNames(locale, people) })}` : count,
      pins: pins.map((pin) => ({
        id: pin.id,
        author: names.member(pin.memberId),
        kind: pin.kind,
        text: names.pinText(pin).trim(),
      })),
    };
  });

  return (
    <article className={styles.sheet}>
      <header className={styles.sheetHead}>
        <h1 className={styles.sheetTitle} dir="auto">{title}</h1>
        <p className={styles.sheetMeta}>
          {version && house.versions.length > 1 ? (
            <span>{t("keep.versionOf", { name: names.member(version.memberId) })}</span>
          ) : null}
          <span>{t("keep.printedOn", { date: today })}</span>
        </p>
      </header>

      {/* planToSvg escapes every text it writes, so the markup is safe to insert. */}
      <div className={styles.sheetPlan} dir="ltr" dangerouslySetInnerHTML={{ __html: svg }} />

      <section className={styles.sheetRooms} aria-labelledby="print-rooms">
        <h2 id="print-rooms" className={styles.sheetHeading}>{t("keep.roomsTitle")}</h2>
        <ul className={styles.roomList}>
          {rooms.map((room) => (
            <li key={room.key} className={styles.roomItem}>
              <div className={styles.roomHead}>
                <span className={styles.roomName} dir="auto">{room.name}</span>
                <span className={styles.roomLine}>{room.line}</span>
              </div>
              {room.pins.length > 0 ? (
                <ul className={styles.pinList}>
                  {room.pins.map((pin) => (
                    <li key={pin.id} className={styles.pinItem}>
                      <p className={styles.pinMeta}>
                        <PinIcon kind={pin.kind} />
                        <span>
                          <bdi>{pin.author}</bdi>
                          {" · "}
                          {t(kindKey(pin.kind))}
                        </span>
                      </p>
                      {pin.text !== "" ? (
                        <p className={styles.pinText} dir="auto">{pin.text}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <footer className={styles.sheetFoot}>
        {qrSvg && share ? (
          <figure className={styles.qr}>
            {/* Made on the server by the qrcode package from a checked link. */}
            <div className={styles.qrCode} dangerouslySetInnerHTML={{ __html: qrSvg }} aria-hidden="true" />
            <figcaption>
              <span>{t("keep.qrCaption")}</span>
              <span className={styles.shareUrl} dir="ltr">{share}</span>
            </figcaption>
          </figure>
        ) : null}
        <p className={styles.madeWith}>{t("keep.madeWith")}</p>
      </footer>
    </article>
  );
}


function kindKey(kind: Pin["kind"]): string {
  if (kind === "voice") return "walk.kindVoice";
  return kind === "photo" ? "walk.kindPhoto" : "walk.kindText";
}

function PinIcon({ kind }: { kind: Pin["kind"] }) {
  if (kind === "voice") {
    return (
      <svg className={styles.pinIcon} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
        <rect x="5.5" y="2" width="5" height="8" rx="2.5" />
        <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5M5.5 14.5h5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "photo") {
    return (
      <svg className={styles.pinIcon} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
        <rect x="2" y="3.5" width="12" height="9.5" rx="1.5" />
        <circle cx="5.75" cy="7" r="1.1" />
        <path d="M3 11.5l3.2-3 2.3 2.2 2-1.8 2.5 2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg className={styles.pinIcon} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M3 4h10M3 8h10M3 12h6.5" strokeLinecap="round" />
    </svg>
  );
}
