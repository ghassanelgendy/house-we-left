"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { listNames, useNames } from "@/components/house/names";
import type { Localize } from "@/components/house/names";
import { LanguageSwitch, useLocale, useT } from "@/components/i18n/LocaleProvider";
import { memoriesKey } from "@/components/plan/PlanView";
import { planToSvg } from "@/lib/plan/svg";
import type { House, Locale } from "@/lib/plan/types";
import { getStore } from "@/lib/store";
import { printedVersion } from "./bundle";
import styles from "./keep.module.css";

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
        <Link className="text-button" href={houseHref(mode, houseId)}>{t("keep.printBack")}</Link>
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
  const today = new Date().toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

  const rooms = plan.rooms.map((room) => {
    const pins = house.pins.filter((p) => p.roomKey === room.key);
    const people = [...new Set(pins.map((p) => p.memberId))].map((id) => names.member(id));
    const count = t(memoriesKey(pins.length), { count: pins.length });
    return {
      key: room.key,
      name: names.room(room),
      line: people.length > 0 ? `${count}${locale === "ar" ? "، " : ", "}${t("keep.fromNames", { names: listNames(locale, people) })}` : count,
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
            <li key={room.key}>
              <span className={styles.roomName} dir="auto">{room.name}</span>
              <span className={styles.roomLine}>{room.line}</span>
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
