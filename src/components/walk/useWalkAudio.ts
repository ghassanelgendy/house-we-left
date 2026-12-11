"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type WalkAudioState = "idle" | "playing" | "blocked" | "missing" | "error";

export interface WalkAudio {
  state: WalkAudioState;
  /** The caller's name for what is loaded (a pin id), or null. */
  currentKey: string | null;
  /** Seconds. `duration` is 0 until the browser knows it. */
  progress: { current: number; duration: number };
  /**
   * Call inside the tap handler, so the browser allows sound. A null url
   * means the recording does not exist yet and reports "missing".
   */
  play: (url: string | null, key?: string) => void;
  pause: () => void;
}

const EVENTS = ["playing", "pause", "ended", "error", "timeupdate", "durationchange"] as const;

/** One shared audio element for the whole walk. */
export function useWalkAudio(): WalkAudio {
  const [state, setState] = useState<WalkAudioState>("idle");
  const [currentKey, setCurrentKey] = useState<string | null>(null);
  const [progress, setProgress] = useState({ current: 0, duration: 0 });
  const element = useRef<HTMLAudioElement | null>(null);
  const listener = useRef<((e: Event) => void) | null>(null);
  const loaded = useRef<string | null>(null);
  const attempt = useRef(0);

  const ensure = useCallback((): HTMLAudioElement => {
    if (element.current) return element.current;
    const el = new Audio();
    el.preload = "auto";
    const onEvent = (e: Event) => {
      if (e.type === "playing") setState("playing");
      else if (e.type === "pause" || e.type === "ended") setState((s) => (s === "playing" ? "idle" : s));
      else if (e.type === "error") setState("error");
      setProgress({
        current: e.type === "ended" ? 0 : el.currentTime,
        duration: Number.isFinite(el.duration) ? el.duration : 0,
      });
    };
    for (const name of EVENTS) el.addEventListener(name, onEvent);
    element.current = el;
    listener.current = onEvent;
    return el;
  }, []);

  useEffect(
    () => () => {
      const el = element.current;
      const onEvent = listener.current;
      if (!el) return;
      if (onEvent) for (const name of EVENTS) el.removeEventListener(name, onEvent);
      el.pause();
      el.removeAttribute("src");
      element.current = null;
      listener.current = null;
      loaded.current = null;
    },
    [],
  );

  const play = useCallback(
    (url: string | null, key?: string) => {
      const mine = ++attempt.current;
      setCurrentKey(key ?? url);
      if (url === null) {
        element.current?.pause();
        setState("missing");
        return;
      }
      const el = ensure();
      if (loaded.current !== url) {
        el.src = url;
        loaded.current = url;
        setProgress({ current: 0, duration: 0 });
      }
      setState("idle");
      el.play().then(
        () => {
          if (attempt.current === mine) setState("playing");
        },
        (err: unknown) => {
          if (attempt.current !== mine) return;
          const name = err instanceof DOMException ? err.name : "";
          // AbortError: a newer play() or pause() replaced this one.
          if (name === "AbortError") return;
          setState(name === "NotSupportedError" ? "error" : "blocked");
        },
      );
    },
    [ensure],
  );

  const pause = useCallback(() => {
    attempt.current++;
    element.current?.pause();
    setState((s) => (s === "playing" ? "idle" : s));
  }, []);

  return useMemo(
    () => ({ state, currentKey, progress, play, pause }),
    [state, currentKey, progress, play, pause],
  );
}
