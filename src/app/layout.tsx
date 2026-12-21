import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Noto_Naskh_Arabic, Noto_Sans_Arabic, Noto_Sans_Devanagari, PT_Sans, Source_Code_Pro } from "next/font/google";
import { cookies, headers } from "next/headers";
import { Splash } from "@/components/splash/Splash";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { APP_NAME, TAGLINE } from "@/lib/brand";
import { LOCALE_COOKIE, dirOf, ensureLocale } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";
import "./globals.css";
import { isLocale, localeFromAcceptLanguage } from "@/lib/i18n/locales";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
});
const ptSans = PT_Sans({
  variable: "--font-pt-sans",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "700"],
});
const sourceCode = Source_Code_Pro({
  variable: "--font-source-code",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});
// Arabic: Noto Naskh for headings (a book hand that sits beside Cormorant), Noto Sans for reading text.
// Script-specific faces load on demand via unicode-range so they do not compete with initial JS chunks.
const arabic = Noto_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  preload: false,
});
// Hindi: Devanagari letters; the Latin faces have none.
const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  preload: false,
});
const arabicDisplay = Noto_Naskh_Arabic({
  variable: "--font-arabic-display",
  subsets: ["arabic"],
  weight: ["500", "600", "700"],
  preload: false,
});

const SITE_URL = "https://house-we-left.amplify.app";
const DESCRIPTION =
  "A family rebuilds a home that no longer exists: one floor plan, each relative's version kept as a layer, and voice notes that play as you walk through the rooms.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${APP_NAME}: ${TAGLINE}`,
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: APP_NAME,
    title: `${APP_NAME}: ${TAGLINE}`,
    description: DESCRIPTION,
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "The House We Left: Teta Aida's floor plan beside the headline 'The house is gone. Walk through it.'",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${APP_NAME}: ${TAGLINE}`,
    description: DESCRIPTION,
    images: ["/og-image.jpg"],
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#111715" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const stored = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale: Locale = isLocale(stored)
    ? stored
    : localeFromAcceptLanguage((await headers()).get("accept-language"));
  const initialTranslations = await ensureLocale(locale);
  const fontClasses = [
    cormorant.variable,
    ptSans.variable,
    sourceCode.variable,
    arabic.variable,
    arabicDisplay.variable,
    devanagari.variable,
  ].join(" ");
  return (
    <html lang={locale} dir={dirOf(locale)} className={fontClasses}>
      <body>
        <Splash />
        <LocaleProvider initial={locale} initialTranslations={initialTranslations}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
