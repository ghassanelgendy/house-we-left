import type { Metadata } from "next";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { PrintSheet } from "@/components/keep/PrintSheet";
import { validShareUrl } from "@/components/keep/bundle";
import { demoArabicNames, demoMemberNamesAr, demoTitleAr } from "@/demo/house";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Print | ${APP_NAME}`,
  robots: { index: false },
  // The address may carry an invite link; it is never passed on to other sites.
  referrer: "no-referrer",
};

type Search = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/**
 * /print?house=<id>&mode=demo|local|cloud&member=<id>&share=<invite link>
 * The house is read in the browser (a local house lives there); the QR code
 * of the invite link is drawn here, with no network call.
 */
export default async function PrintPage({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const rawMode = one(q.mode);
  const mode = rawMode === "local" || rawMode === "cloud" ? rawMode : "demo";
  const houseId = (one(q.house) ?? "").slice(0, 200);
  const member = one(q.member)?.slice(0, 200);

  const h = await headers();
  const first = (name: string) => h.get(name)?.split(",")[0]?.trim() || undefined;
  const host = first("x-forwarded-host") ?? first("host") ?? "";
  const proto = first("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  const share = validShareUrl(one(q.share), `${proto}://${host}`);
  let qr: string | null = null;
  if (share) {
    try {
      qr = await QRCode.toString(share, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#161c1a", light: "#ffffff" } });
    } catch {
      qr = null;
    }
  }

  return (
    <PrintSheet
      houseId={houseId}
      mode={mode}
      member={member}
      share={qr ? share : null}
      qrSvg={qr}
      localize={mode === "demo" ? { title: demoTitleAr, roomName: demoArabicNames, memberName: demoMemberNamesAr } : undefined}
    />
  );
}
