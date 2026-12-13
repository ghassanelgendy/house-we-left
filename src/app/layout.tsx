import type { Metadata, Viewport } from "next";
import { Aref_Ruqaa, Cormorant_Garamond, IBM_Plex_Sans_Arabic, PT_Sans, Source_Code_Pro } from "next/font/google";
import { cookies } from "next/headers";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { APP_NAME, TAGLINE } from "@/lib/brand";
import { LOCALE_COOKIE, dirOf } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
});
const ptSans = PT_Sans({
  variable: "--font-pt-sans",
  subsets: ["latin"],
  weight: ["400", "700"],
});
const sourceCode = Source_Code_Pro({
  variable: "--font-source-code",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});
const arabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
});
const ruqaa = Aref_Ruqaa({
  variable: "--font-arabic-display",
  subsets: ["arabic"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: `${APP_NAME}: ${TAGLINE}`,
  description:
    "A family rebuilds a home that no longer exists: one floor plan, each relative's version kept as a layer, and real voice notes that play as you walk through the rooms.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#111715" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const stored = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale: Locale = stored === "ar" ? "ar" : "en";
  const fontClasses = [
    cormorant.variable,
    ptSans.variable,
    sourceCode.variable,
    arabic.variable,
    ruqaa.variable,
  ].join(" ");
  return (
    <html lang={locale} dir={dirOf(locale)} className={fontClasses}>
      <body>
        <LocaleProvider initial={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
