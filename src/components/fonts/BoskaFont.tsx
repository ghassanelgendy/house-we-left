"use client";

import { useEffect } from "react";

/**
 * Boska is free to use but not to redistribute, so it is linked from
 * Fontshare rather than bundled. The stylesheet is added after the page has
 * rendered, so a slow or unreachable font host never delays the page: text
 * shows at once in the fallback serif and switches to Boska when it arrives.
 */
export const BOSKA_CSS = "https://api.fontshare.com/v2/css?f[]=boska@400,500,400i&display=swap";

export function BoskaFont() {
  useEffect(() => {
    if (document.querySelector(`link[data-font="boska"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = BOSKA_CSS;
    link.dataset.font = "boska";
    document.head.appendChild(link);
  }, []);
  return null;
}
