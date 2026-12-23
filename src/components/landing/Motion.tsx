"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { homePath } from "@/lib/i18n/locales";
import type { Locale } from "@/lib/plan/types";

/**
 * Two small jobs for the prerendered landing page: move to the page in the
 * visitor's language when they pick another one, and mark each block as it
 * scrolls in. The movement itself is CSS (landing.module.css).
 */
export function Motion({ pageLocale }: { pageLocale: Locale }) {
  const router = useRouter();
  const { locale } = useLocale();

  // The inline script marks a loaded page; one reached by a link inside the app needs it done here.
  useLayoutEffect(() => {
    document.querySelector("[data-landing]")?.setAttribute("data-js", "");
  }, []);

  useEffect(() => {
    if (locale !== pageLocale) router.replace(`${homePath(locale)}${location.search}${location.hash}`, { scroll: false });
  }, [locale, pageLocale, router]);

  useEffect(() => {
    const blocks = document.querySelectorAll<HTMLElement>("[data-landing] [data-reveal]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-in", "");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const block of blocks) observer.observe(block);
    return () => observer.disconnect();
  }, [pageLocale]);

  return null;
}
