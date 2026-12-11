"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isInAppBrowser, pickRecordingType } from "@/lib/media/recordingType";
import { MAX_VOICE_SECONDS } from "@/lib/store/types";

export type RecorderState =
  | "idle" | "requesting" | "recording" | "recorded" | "denied" | "unsupported" | "error";

export interface Recording {
  blob: Blob;
  /** An object URL for playing it back here; revoked when the recording is dropped. */
  url: string;
  durationSec: number;
  mimeType: string;
}

export interface Recorder {
  state: RecorderState;
  /** Whole seconds recorded so far (or in the finished recording). */
  elapsed: number;
  recording: Recording | null;
  /** True inside a social or chat app's own browser. */
  inApp: boolean;
  /** Call from a tap: the browser asks for the microphone then. */
  start: () => void;
  stop: () => void;
  /** Drops the recording and goes back to idle. */
  reset: () => void;
}

export interface RecorderOptions {
  /** Called about 30 times a second while recording, with a loudness from 0 to 1. */
  onLevel?: (level: number) => void;
}

const BITS_PER_SECOND = 32000;
const CHUNK_MS = 1000;

function recordingSupported(): boolean {
  return typeof window !== "undefined"
    && typeof window.MediaRecorder === "function"
    && typeof navigator.mediaDevices?.getUserMedia === "function";
}

/**
 * Records one voice note with MediaRecorder at 32 kbps, up to
 * MAX_VOICE_SECONDS. The microphone is let go as soon as recording stops and
 * when the component goes away.
 */
export function useRecorder(options: RecorderOptions = {}): Recorder {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [inApp] = useState(() => typeof navigator !== "undefined" && isInAppBrowser(navigator.userAgent));

  const onLevel = useRef(options.onLevel);
  useEffect(() => {
    onLevel.current = options.onLevel;
  });

  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const frame = useRef(0);
  const ticker = useRef<number | null>(null);
  const startedAt = useRef(0);
  const urlRef = useRef<string | null>(null);
  /** Bumped by reset and unmount, so a late callback from an older recording does nothing. */
  const run = useRef(0);

  const release = useCallback(() => {
    if (ticker.current !== null) window.clearInterval(ticker.current);
    ticker.current = null;
    window.cancelAnimationFrame(frame.current);
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = null;
    void audioCtx.current?.close().catch(() => undefined);
    audioCtx.current = null;
  }, []);

  const dropUrl = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  useEffect(() => {
    if (!recordingSupported()) {
      // Known only in the browser, after the first paint.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState("unsupported");
    }
  }, []);

  useEffect(
    () => () => {
      run.current++;
      const rec = recorder.current;
      recorder.current = null;
      if (rec && rec.state !== "inactive") {
        try {
          rec.stop();
        } catch { /* already stopped */ }
      }
      release();
      dropUrl();
    },
    [release, dropUrl],
  );

  const stop = useCallback(() => {
    const rec = recorder.current;
    if (!rec || rec.state === "inactive") return;
    try {
      rec.stop();
    } catch {
      release();
      setState("error");
    }
  }, [release]);

  const meter = useCallback((media: MediaStream) => {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC || !onLevel.current) return;
    try {
      const ctx = new AC();
      audioCtx.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(media).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const x of data) sum += ((x - 128) / 128) ** 2;
        // Speech sits low on this scale, so it is lifted to fill the bar.
        onLevel.current?.(Math.min(1, Math.sqrt(sum / data.length) * 4));
        frame.current = window.requestAnimationFrame(tick);
      };
      frame.current = window.requestAnimationFrame(tick);
    } catch {
      // The level bar is a nicety; recording goes on without it.
    }
  }, []);

  const start = useCallback(() => {
    if (!recordingSupported()) {
      setState("unsupported");
      return;
    }
    const mine = ++run.current;
    dropUrl();
    setRecording(null);
    setElapsed(0);
    setState("requesting");

    // Called straight from the tap, before any await, so the browser links the prompt to it.
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(
      (media) => {
        if (run.current !== mine) {
          for (const track of media.getTracks()) track.stop();
          return;
        }
        stream.current = media;
        const type = pickRecordingType((t) => MediaRecorder.isTypeSupported(t));
        let rec: MediaRecorder;
        try {
          rec = new MediaRecorder(media, {
            ...(type ? { mimeType: type } : {}),
            audioBitsPerSecond: BITS_PER_SECOND,
          });
        } catch {
          release();
          setState("unsupported");
          return;
        }
        recorder.current = rec;
        const chunks: Blob[] = [];
        rec.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        rec.onerror = () => {
          if (run.current !== mine) return;
          recorder.current = null;
          release();
          setState("error");
        };
        rec.onstop = () => {
          const seconds = Math.min((performance.now() - startedAt.current) / 1000, MAX_VOICE_SECONDS);
          release();
          if (run.current !== mine) return;
          recorder.current = null;
          const mimeType = (rec.mimeType || type || "audio/webm").trim();
          const blob = new Blob(chunks, { type: mimeType });
          if (blob.size === 0) {
            setState("error");
            return;
          }
          dropUrl();
          const url = URL.createObjectURL(blob);
          urlRef.current = url;
          const durationSec = Math.max(1, Math.round(seconds));
          setElapsed(durationSec);
          setRecording({ blob, url, durationSec, mimeType });
          setState("recorded");
        };

        startedAt.current = performance.now();
        try {
          rec.start(CHUNK_MS);
        } catch {
          recorder.current = null;
          release();
          setState("error");
          return;
        }
        setState("recording");
        meter(media);
        ticker.current = window.setInterval(() => {
          const secs = (performance.now() - startedAt.current) / 1000;
          setElapsed(Math.min(Math.floor(secs), MAX_VOICE_SECONDS));
          if (secs >= MAX_VOICE_SECONDS) stop();
        }, 250);
      },
      (err: unknown) => {
        if (run.current !== mine) return;
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") {
          setState(inApp && name === "SecurityError" ? "unsupported" : "denied");
        } else if (name === "NotFoundError" || name === "NotSupportedError" || name === "TypeError" || inApp) {
          setState("unsupported");
        } else {
          setState("error");
        }
      },
    );
  }, [dropUrl, inApp, meter, release, stop]);

  const reset = useCallback(() => {
    run.current++;
    const rec = recorder.current;
    recorder.current = null;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch { /* already stopped */ }
    }
    release();
    dropUrl();
    setRecording(null);
    setElapsed(0);
    setState(recordingSupported() ? "idle" : "unsupported");
  }, [dropUrl, release]);

  return { state, elapsed, recording, inApp, start, stop, reset };
}
