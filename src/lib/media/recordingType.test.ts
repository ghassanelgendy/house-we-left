import { test } from "node:test";
import assert from "node:assert/strict";
import {
  audioTypeFromName, extensionFor, formatDuration, isInAppBrowser, pickRecordingType,
} from "./recordingType.ts";

const supports = (...types: string[]) => (t: string) => types.includes(t);

test("pickRecordingType prefers mp4, then webm with opus, then plain webm", () => {
  assert.equal(pickRecordingType(supports("audio/mp4", "audio/webm;codecs=opus", "audio/webm")), "audio/mp4");
  assert.equal(pickRecordingType(supports("audio/webm;codecs=opus", "audio/webm")), "audio/webm;codecs=opus");
  assert.equal(pickRecordingType(supports("audio/webm")), "audio/webm");
});

test("pickRecordingType is null when nothing fits, and survives a check that throws", () => {
  assert.equal(pickRecordingType(supports("audio/ogg")), null);
  assert.equal(pickRecordingType(() => { throw new Error("no"); }), null);
});

test("extensionFor ignores parameters and case", () => {
  assert.equal(extensionFor("audio/mp4"), "m4a");
  assert.equal(extensionFor("audio/webm;codecs=opus"), "webm");
  assert.equal(extensionFor("Audio/MPEG"), "mp3");
  assert.equal(extensionFor("image/jpeg"), "jpg");
  assert.equal(extensionFor("application/x-unknown"), "bin");
  assert.equal(extensionFor(""), "bin");
});

test("audioTypeFromName reads common audio extensions", () => {
  assert.equal(audioTypeFromName("Voice 001.M4A"), "audio/mp4");
  assert.equal(audioTypeFromName("note.opus"), "audio/ogg");
  assert.equal(audioTypeFromName("photo.jpg"), null);
  assert.equal(audioTypeFromName("noextension"), null);
});

test("formatDuration gives minutes and two-digit seconds", () => {
  assert.equal(formatDuration(21), "0:21");
  assert.equal(formatDuration(299), "4:59");
  assert.equal(formatDuration(300), "5:00");
  assert.equal(formatDuration(21.9), "0:21");
  assert.equal(formatDuration(723), "12:03");
  assert.equal(formatDuration(-4), "0:00");
  assert.equal(formatDuration(Number.NaN), "0:00");
  assert.equal(formatDuration(Number.POSITIVE_INFINITY), "0:00");
});

test("isInAppBrowser spots app browsers and leaves Safari and Chrome alone", () => {
  const safari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const chrome =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  assert.equal(isInAppBrowser(safari), false);
  assert.equal(isInAppBrowser(chrome), false);
  assert.equal(isInAppBrowser(`${safari} [FBAN/FBIOS;FBAV/480.0]`), true);
  assert.equal(isInAppBrowser(`${safari} Instagram 350.0`), true);
  assert.equal(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 WhatsApp/2.24"), true);
});
