import type { Metadata, Viewport } from "next";
import { Noto_Naskh_Arabic } from "next/font/google";
import { cookies } from "next/headers";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { APP_NAME, TAGLINE } from "@/lib/brand";
import { LOCALE_COOKIE, dirOf } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";
import "./globals.css";

const arabic = Noto_Naskh_Arabic({ variable: "--font-arabic", subsets: ["arabic"], weight: ["400", "500", "700"] });

export const metadata: Metadata = {
  title: `${APP_NAME}: ${TAGLINE}`,
  description:
    "A family rebuilds a home that no longer exists: one floor plan, each relative's version kept as a layer, and real voice notes that play as you walk through the rooms.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#161c1a" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const stored = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale: Locale = stored === "ar" ? "ar" : "en";
  return (
    <html lang={locale} dir={dirOf(locale)} className={arabic.variable}>
      <head>
        {/* Boska is free to use but not to redistribute, so it is linked, not bundled. */}
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="" />
        <link href="https://api.fontshare.com/v2/css?f[]=boska@400,500,400i&display=swap" rel="stylesheet" />
      </head>
      <body>
        <LocaleProvider initial={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
