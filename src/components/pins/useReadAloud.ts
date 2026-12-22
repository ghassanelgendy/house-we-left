"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const ARABIC = /[؀-ۿ]/;

/** The language a memory is written in, as far as its letters tell; the fallback otherwise. */
export function speechLang(text: string, fallback: string): string {
  const isArabic = ARABIC.test(text);
  if (isArabic) return ["ar", "fa", "ur"].includes(fallback) ? fallback : "ar";
  return ["ar", "fa", "ur"].includes(fallback) ? "en" : fallback;
}

/** The first voice on this device that speaks the language, or null. */
export function voiceFor<V extends { lang: string }>(voices: readonly V[], lang: string): V | null {
  return voices.find((v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang) ?? null;
}

const synth = () => (typeof window === "undefined" ? undefined : window.speechSynthesis);
const NONE: SpeechSynthesisVoice[] = [];
let known = NONE;

function readVoices(): SpeechSynthesisVoice[] {
  const now = synth()?.getVoices() ?? NONE;
  if (now.length !== known.length) known = now;
  return known;
}

function watchVoices(changed: () => void) {
  const s = synth();
  s?.addEventListener?.("voiceschanged", changed);
  return () => s?.removeEventListener?.("voiceschanged", changed);
}

/**
 * Reads a memory in the device's own voice, for recordings that do not exist
 * yet. Nothing leaves the browser by our doing and no service is paid for.
 * `available` is false when the device has no voice for the text's language.
 */
export function useReadAloud() {
  const voices = useSyncExternalStore(watchVoices, readVoices, () => NONE);
  const [reading, setReading] = useState<string | null>(null);

  const stop = useCallback(() => {
    synth()?.cancel();
    setReading(null);
  }, []);
  useEffect(() => () => synth()?.cancel(), []);

  const available = useCallback(
    (text: string, fallback: string) => text !== "" && voiceFor(voices, speechLang(text, fallback)) !== null,
    [voices],
  );

  const read = useCallback(
    (key: string, text: string, fallback: string) => {
      const s = synth();
      const voice = voiceFor(voices, speechLang(text, fallback));
      if (!s || !voice) return;
      s.cancel();
      const words = new SpeechSynthesisUtterance(text);
      words.voice = voice;
      words.lang = voice.lang;
      words.rate = 0.92;
      const done = () => setReading((k) => (k === key ? null : k));
      words.onend = done;
      words.onerror = done;
      setReading(key);
      s.speak(words);
    },
    [voices],
  );

  return { reading, available, read, stop };
}
