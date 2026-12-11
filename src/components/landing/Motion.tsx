"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";

/**
 * The page's small script: lets each part of a section arrive once as it
 * comes into view, and asks the server for the page again when the visitor
 * switches language, so the server-rendered text follows.
 */
export function Motion() {
  const router = useRouter();
  const { locale } = useLocale();
  const first = useRef(locale);

  useEffect(() => {
    if (first.current === locale) return;
    first.current = locale;
    router.refresh();
  }, [locale, router]);

  useEffect(() => {
    // After a client-side navigation the inline flag script has not run.
    document.querySelector("[data-landing]")?.setAttribute("data-js", "");
    const parts = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (typeof IntersectionObserver === "undefined") {
      for (const el of parts) el.setAttribute("data-in", "");
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-in", "");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    for (const el of parts) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return null;
}
