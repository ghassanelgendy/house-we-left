"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";

gsap.registerPlugin(ScrollTrigger);

/**
 * Calm architectural motion & scroll choreography powered by GSAP + ScrollTrigger.
 * Everything runs on GPU-composited transform/opacity, respects prefers-reduced-motion,
 * and cleans up cleanly via gsap.matchMedia().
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
    const root = document.querySelector<HTMLElement>("[data-landing]");
    if (!root) return;
    root.setAttribute("data-js", "");
    root.setAttribute("data-gsap", "");

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: reduce)", () => {
      root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
        el.setAttribute("data-in", "");
      });
    });

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const isRtl = document.documentElement.dir === "rtl";

      // 1. Calm architectural scroll progress hairline along the masthead
      const progress = root.querySelector<HTMLElement>("[data-scroll-progress]");
      if (progress) {
        gsap.set(progress, {
          scaleX: 0,
          transformOrigin: isRtl ? "right center" : "left center",
        });
        gsap.to(progress, {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.35,
          },
        });
      }

      // 2. Calm choreographed hero entrance (ink settling onto weathered paper)
      const heroLines = root.querySelectorAll<HTMLElement>("[data-hero-line]");
      const heroLoads = root.querySelectorAll<HTMLElement>("[data-hero-load]");
      const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });

      if (heroLines.length > 0) {
        heroTl.fromTo(
          heroLines,
          { yPercent: 108, opacity: 0.01 },
          { yPercent: 0, opacity: 1, duration: 0.92, stagger: 0.1, clearProps: "transform,opacity" },
          0.08,
        );
      }
      if (heroLoads.length > 0) {
        heroTl.fromTo(
          heroLoads,
          { y: 16, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.72, stagger: 0.075, clearProps: "transform,opacity" },
          0.22,
        );
      }

      // 3. Calm scroll-triggered reveals (batched so sibling items stagger naturally)
      const reveals = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
      const planReveals = reveals.filter((el) => el.hasAttribute("data-reveal-plan"));
      const cardReveals = reveals.filter((el) => el.hasAttribute("data-reveal-card"));
      const standardReveals = reveals.filter(
        (el) => !el.hasAttribute("data-reveal-plan") && !el.hasAttribute("data-reveal-card"),
      );

      gsap.set(standardReveals, { opacity: 0, y: 20 });
      ScrollTrigger.batch(standardReveals, {
        start: "top 90%",
        once: true,
        onEnter: (batch) => {
          batch.forEach((el) => el.setAttribute("data-in", ""));
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            duration: 0.82,
            stagger: 0.065,
            ease: "power3.out",
            overwrite: true,
            clearProps: "transform,opacity",
          });
        },
      });

      planReveals.forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 18, scale: 0.965 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 1.05,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
              onEnter: () => el.setAttribute("data-in", ""),
            },
          },
        );
      });

      cardReveals.forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 34 },
          {
            opacity: 1,
            y: 0,
            duration: 0.95,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
              onEnter: () => el.setAttribute("data-in", ""),
            },
          },
        );
      });

      // 4. Meditative scroll-scrubbed parallax on botanical ferns, split showcase & journal sheet
      const fernTL = root.querySelector<HTMLElement>("[data-parallax-fern='tl']");
      const fernBR = root.querySelector<HTMLElement>("[data-parallax-fern='br']");
      if (fernTL) {
        gsap.to(fernTL, {
          y: 18,
          rotation: 3,
          ease: "none",
          scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 1.4 },
        });
      }
      if (fernBR) {
        gsap.to(fernBR, {
          y: -18,
          rotation: 177,
          ease: "none",
          scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 1.4 },
        });
      }

      const showSection = root.querySelector<HTMLElement>("[data-parallax-show]");
      const showA = root.querySelector<HTMLElement>("[data-parallax-split='a']");
      const showB = root.querySelector<HTMLElement>("[data-parallax-split='b']");
      if (showSection && showA && showB) {
        gsap.fromTo(
          showA,
          { y: 18 },
          {
            y: -10,
            ease: "none",
            scrollTrigger: { trigger: showSection, start: "top bottom", end: "bottom top", scrub: 1.2 },
          },
        );
        gsap.fromTo(
          showB,
          { y: 26 },
          {
            y: -14,
            ease: "none",
            scrollTrigger: { trigger: showSection, start: "top bottom", end: "bottom top", scrub: 1.2 },
          },
        );
      }

      const sheet = root.querySelector<HTMLElement>("[data-parallax-sheet]");
      if (sheet) {
        gsap.fromTo(
          sheet,
          { y: 20 },
          {
            y: -10,
            ease: "none",
            scrollTrigger: { trigger: sheet, start: "top bottom", end: "bottom top", scrub: 1.1 },
          },
        );
      }

      ScrollTrigger.refresh();
    });

    return () => {
      mm.revert();
    };
  }, [locale]);

  return null;
}
