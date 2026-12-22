"use client";

import { useState } from "react";
import styles from "./Splash.module.css";

/**
 * A house drawn line by line on the blueprint stage, shown for about half a second
 * on the first page load of a visit. Pure CSS, so it plays before the page is interactive and
 * leaves the DOM when the fade ends. It never takes clicks, and reduced motion skips it.
 */
export function Splash() {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <div className={styles.splash} aria-hidden="true" onAnimationEnd={(e) => { if (e.animationName === styles.fade) setGone(true); }}>
      <svg className={styles.house} viewBox="0 0 160 120" fill="none" strokeLinecap="square" strokeLinejoin="miter">
        <path className={`${styles.line} ${styles.ground}`} pathLength="1" d="M6 108 H154" />
        <path className={`${styles.line} ${styles.walls}`} pathLength="1" d="M34 108 V56 H126 V108" />
        <path className={`${styles.line} ${styles.roof}`} pathLength="1" d="M24 58 L80 14 L136 58" />
        <path className={`${styles.line} ${styles.chimney}`} pathLength="1" d="M104 32 V16 H116 V42" />
        <path className={`${styles.line} ${styles.door}`} pathLength="1" d="M68 108 V80 H92 V108" />
        <path className={`${styles.line} ${styles.window}`} pathLength="1" d="M42 68 H60 V86 H42 Z M45 77 H57" />
        <path className={`${styles.line} ${styles.window2}`} pathLength="1" d="M100 68 H118 V86 H100 Z M109 68 V86" />
        <rect className={styles.glow} x="100" y="68" width="18" height="18" />
        <circle className={styles.pin} cx="80" cy="94" r="3" />
      </svg>
    </div>
  );
}
