import type { Metadata, Viewport } from "next";
import { Amiri, Cormorant_Garamond, Noto_Naskh_Arabic, Noto_Sans_Arabic, Noto_Sans_Devanagari, PT_Sans } from "next/font/google";
import { Splash } from "@/components/splash/Splash";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { APP_NAME, TAGLINE } from "@/lib/brand";
import { LOCALE_COOKIE } from "@/lib/i18n";
import { LOCALES } from "@/lib/i18n/locales";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["600"],
});
const ptSans = PT_Sans({
  variable: "--font-pt-sans",
  subsets: ["latin"],
  weight: ["400", "700"],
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
// Teta Aida's own words: Amiri, after the type of Cairo's Bulaq press.
const arabicVoice = Amiri({
  variable: "--font-arabic-voice",
  subsets: ["arabic"],
  weight: ["400"],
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

/**
 * Runs before first paint. Picks the language (the address, then the saved
 * choice, then the browser's list), sends a non-English visitor from "/" to
 * their own prerendered front page, and lets the opening drawing play once per visit.
 * `data-wait` hides a page prerendered in English until the visitor's language is in (globals.css).
 */
const BOOT = `(()=>{var d=document.documentElement;try{var ok=${JSON.stringify(Object.fromEntries(LOCALES.map((l) => [l.code, l.dir])))};var has=function(x){return Object.prototype.hasOwnProperty.call(ok,x)};var k="${LOCALE_COOKIE}";var p=location.pathname.slice(1);var l="";if(has(p)&&p!=="en"){l=p;document.cookie=k+"="+l+"; path=/; max-age=31536000; samesite=lax";}else{var c=document.cookie.match(new RegExp("(?:^|; )"+k+"=([^;]+)"));l=c?decodeURIComponent(c[1]):"";if(!has(l)){l="en";var n=navigator.languages||[navigator.language||""];for(var i=0;i<n.length;i++){var b=String(n[i]).toLowerCase().split("-")[0];if(has(b)){l=b;break;}}}if(p===""&&l!=="en"){d.style.visibility="hidden";location.replace("/"+l+location.search+location.hash);}}if(l!=="en"&&p!==l&&p!=="")d.setAttribute("data-wait","");d.lang=l;d.dir=ok[l];}catch(e){}try{if(sessionStorage.getItem("hwl_seen"))d.setAttribute("data-seen","");sessionStorage.setItem("hwl_seen","1");}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const fontClasses = [
    cormorant.variable,
    ptSans.variable,
    arabic.variable,
    arabicDisplay.variable,
    arabicVoice.variable,
    devanagari.variable,
  ].join(" ");
  return (
    <html lang="en" dir="ltr" className={fontClasses} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      </head>
      <body>
        <Splash />
        <LocaleProvider initial="en">{children}</LocaleProvider>
      </body>
    </html>
  );
}
