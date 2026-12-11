"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { allowedMediaType } from "@/lib/media/mediaTypes";
import { audioTypeFromName, formatDuration } from "@/lib/media/recordingType";
import { MAX_MEDIA_BYTES, MAX_VOICE_SECONDS } from "@/lib/store/types";
import { useRecorder } from "./useRecorder";
import styles from "./Pins.module.css";

/** A voice note ready to save: recorded here, or a file the visitor chose. */
export interface VoiceNote {
  blob: Blob;
  /** Unknown for some files. */
  durationSec?: number;
  source: "recorded" | "file";
}

export interface VoiceRecorderProps {
  /** Called with the note when one is ready, and with null when it is dropped. */
  onChange: (note: VoiceNote | null) => void;
  /** For the label that ties the recorder to its form. */
  describedBy?: string;
}

/** Seconds in an audio file, or undefined when the browser cannot tell (as with some WebM files). */
function readDuration(url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const probe = new Audio();
    probe.preload = "metadata";
    const done = (value: number | undefined) => {
      probe.removeAttribute("src");
      resolve(value);
    };
    probe.onloadedmetadata = () => done(Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : undefined);
    probe.onerror = () => done(undefined);
    window.setTimeout(() => done(undefined), 5000);
    probe.src = url;
  });
}

type Chosen = { blob: Blob; url: string; name: string; durationSec?: number };

function useReducedMotion(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setStill(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return still;
}

/** Record / Stop / Play back / Record again, with a plain file picker as the way round a blocked microphone. */
export function VoiceRecorder({ onChange, describedBy }: VoiceRecorderProps) {
  const t = useT();
  const still = useReducedMotion();
  const bar = useRef<HTMLSpanElement | null>(null);
  const onLevel = useCallback((level: number) => {
    if (bar.current) bar.current.style.transform = `scaleX(${level.toFixed(3)})`;
  }, []);
  const rec = useRecorder({ onLevel: still ? undefined : onLevel });

  const fileId = useId();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const player = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const stopButton = useRef<HTMLButtonElement | null>(null);
  const recordButton = useRef<HTMLButtonElement | null>(null);
  const playButton = useRef<HTMLButtonElement | null>(null);

  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });

  /* Hand the finished recording up, and move focus to what comes next. */
  const recording = rec.recording;
  useEffect(() => {
    if (recording) {
      report.current({ blob: recording.blob, durationSec: recording.durationSec, source: "recorded" });
      playButton.current?.focus();
    }
  }, [recording]);
  useEffect(() => {
    if (rec.state === "recording") stopButton.current?.focus();
  }, [rec.state]);

  useEffect(() => () => {
    if (chosen) URL.revokeObjectURL(chosen.url);
  }, [chosen]);

  /** False once the recorder has left the page; a file still being read then frees its URL itself. */
  const mounted = useRef(true);
  /** Numbers each file chosen, so only the newest one is kept. */
  const picks = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const playUrl = chosen?.url ?? recording?.url ?? null;

  const togglePlay = () => {
    const el = player.current;
    if (!el || !playUrl) return;
    if (!el.paused) {
      el.pause();
      return;
    }
    el.currentTime = 0;
    el.play().catch(() => setPlaying(false));
  };

  const startRecording = () => {
    player.current?.pause();
    setChosen(null);
    setFileError(null);
    report.current(null);
    rec.start();
  };

  const again = () => {
    player.current?.pause();
    rec.reset();
    report.current(null);
    window.setTimeout(() => recordButton.current?.focus(), 0);
  };

  const removeFile = () => {
    player.current?.pause();
    setChosen(null);
    report.current(null);
    if (fileInput.current) fileInput.current.value = "";
    window.setTimeout(() => fileInput.current?.focus(), 0);
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setFileError(null);
    if (!file) return;
    const type = file.type || audioTypeFromName(file.name) || "";
    // The same list the server accepts (src/lib/media/mediaTypes.ts).
    if (!allowedMediaType(type, "voice")) {
      setFileError(t("pins.fileNotAudio"));
      e.target.value = "";
      return;
    }
    if (file.size > MAX_MEDIA_BYTES) {
      setFileError(t("pins.fileTooBig"));
      e.target.value = "";
      return;
    }
    const blob = file.type ? file : new Blob([file], { type });
    const url = URL.createObjectURL(blob);
    picks.current += 1;
    const pick = picks.current;
    const seconds = await readDuration(url);
    // Gone from the page, or another file was chosen meanwhile: this URL would never be freed.
    if (!mounted.current || pick !== picks.current) {
      URL.revokeObjectURL(url);
      return;
    }
    if (seconds !== undefined && seconds > MAX_VOICE_SECONDS + 0.5) {
      URL.revokeObjectURL(url);
      setFileError(t("pins.fileTooLong"));
      e.target.value = "";
      return;
    }
    player.current?.pause();
    if (rec.state === "recorded") rec.reset();
    const durationSec = seconds === undefined ? undefined : Math.max(1, Math.round(seconds));
    setChosen({ blob, url, name: file.name, durationSec });
    report.current({ blob, durationSec, source: "file" });
  };

  const blocked = rec.state === "denied" || rec.state === "unsupported";
  const hasNote = chosen !== null || rec.state === "recorded";

  return (
    <div className={styles.recorder} aria-describedby={describedBy}>
      {playUrl ? (
        <audio
          ref={player}
          src={playUrl}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
      ) : null}

      {chosen ? (
        <>
          <p>
            {t("pins.fileChosen", { name: chosen.name })}
            {chosen.durationSec ? ` · ${formatDuration(chosen.durationSec)}` : ""}
          </p>
          <div className={styles.row}>
            <button ref={playButton} type="button" className="text-button" onClick={togglePlay}>
              {t(playing ? "pins.pausePlayback" : "pins.playBack")}
            </button>
            <button type="button" className="text-button" onClick={removeFile}>{t("pins.removeFile")}</button>
          </div>
        </>
      ) : rec.state === "recording" ? (
        <>
          <div className={styles.row}>
            <button ref={stopButton} type="button" className="action" onClick={rec.stop}>
              {t("pins.stop")}
            </button>
            <span className={styles.timer} role="timer" aria-label={t("pins.timerLabel")}>
              {formatDuration(rec.elapsed)} / {formatDuration(MAX_VOICE_SECONDS)}
            </span>
          </div>
          {still ? null : (
            <span className={styles.meter} aria-hidden="true">
              <span ref={bar} className={styles.level} />
            </span>
          )}
          <p className={styles.quiet} role="status">{t("pins.recordingNow")}</p>
        </>
      ) : rec.state === "recorded" && recording ? (
        <>
          <p role="status">{t("pins.recorded", { time: formatDuration(recording.durationSec) })}</p>
          <div className={styles.row}>
            <button ref={playButton} type="button" className="text-button" onClick={togglePlay}>
              {t(playing ? "pins.pausePlayback" : "pins.playBack")}
            </button>
            <button type="button" className="text-button" onClick={again}>{t("pins.recordAgain")}</button>
          </div>
        </>
      ) : blocked ? (
        <div className={styles.problem} role="alert">
          <p>{t(rec.state === "denied" ? "pins.micDenied" : "pins.micUnsupported")}</p>
          {rec.inApp ? <p>{t("pins.inAppHint")}</p> : null}
          {rec.state === "denied" ? (
            <p>
              <button type="button" className="text-button" onClick={startRecording}>{t("pins.tryMicAgain")}</button>
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className={styles.row}>
            <button
              ref={recordButton}
              type="button"
              className="action"
              onClick={startRecording}
              disabled={rec.state === "requesting"}
            >
              {t("pins.record")}
            </button>
          </div>
          <p className={styles.quiet} role="status">
            {rec.state === "requesting" ? t("pins.waitingForMic")
              : rec.state === "error" ? t("pins.recordError")
              : t("pins.recordHint", { max: Math.round(MAX_VOICE_SECONDS / 60) })}
          </p>
        </>
      )}

      {rec.state === "recording" || hasNote ? null : (
        <div className={styles.fileRow}>
          {/* The input comes first, so its focus ring can be drawn on the label after it. */}
          <input
            ref={fileInput}
            id={fileId}
            className={styles.file}
            type="file"
            accept="audio/*"
            onChange={(e) => void onFile(e)}
          />
          <label className={blocked ? styles.fileLabelStrong : styles.fileLabel} htmlFor={fileId}>
            {t(blocked ? "pins.chooseAudioInstead" : "pins.chooseAudio")}
          </label>
        </div>
      )}
      {fileError ? <p className={styles.error} role="alert">{fileError}</p> : null}
    </div>
  );
}
