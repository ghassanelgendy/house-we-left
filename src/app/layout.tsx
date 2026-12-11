import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { LocaleProvider, LOCALE_COOKIE } from "@/components/i18n/LocaleProvider";
import { APP_NAME, TAGLINE } from "@/lib/brand";
import { dirOf } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";
import "./globals.css";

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
    <html lang={locale} dir={dirOf(locale)}>
      <body>
        <LocaleProvider initial={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
