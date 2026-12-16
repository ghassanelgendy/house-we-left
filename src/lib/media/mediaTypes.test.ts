import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedMediaType, matchesMagic, mediaFamily } from "./mediaTypes.ts";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

test("allowedMediaType accepts only the exact list, per kind", () => {
  assert.equal(allowedMediaType("image/JPEG", "photo"), "image/jpeg");
  assert.equal(allowedMediaType("image/heic", "photo"), "image/heic");
  assert.equal(allowedMediaType("audio/mp4", "voice"), "audio/mp4");
  assert.equal(allowedMediaType("video/webm", "voice"), "video/webm");
  assert.equal(allowedMediaType("audio/mp4", "photo"), null);
  assert.equal(allowedMediaType("image/png", "voice"), null);
  for (const bad of [
    "image/svg+xml", "audio/x+xml", "audio/mp4+xml", "text/html", "application/xhtml+xml", "image/", "audio",
    "video/mp4x", "video/webmx", "audio/flac", "", "image/jpeg/x",
  ]) {
    assert.equal(allowedMediaType(bad), null, bad);
  }
});

test("parameters are allowed only on audio/webm, audio/ogg and video/webm", () => {
  assert.equal(allowedMediaType("audio/webm; codecs=opus", "voice"), "audio/webm;codecs=opus");
  assert.equal(allowedMediaType("audio/ogg;codecs=opus", "voice"), "audio/ogg;codecs=opus");
  assert.equal(allowedMediaType('video/webm;codecs="opus"', "voice"), 'video/webm;codecs="opus"');
  assert.equal(allowedMediaType("audio/mp4;codecs=mp4a.40.2", "voice"), "audio/mp4;codecs=mp4a.40.2");
  assert.equal(allowedMediaType("audio/mpeg;codecs=mp3", "voice"), null);
  assert.equal(allowedMediaType("audio/mp4;codecs=<script>", "voice"), null);
  assert.equal(allowedMediaType("image/jpeg;x=y", "photo"), null);
  assert.equal(allowedMediaType("audio/webm;codecs=<script>", "voice"), null);
});

test("matchesMagic checks the first bytes against the type's family", () => {
  assert.equal(matchesMagic("image/jpeg", bytes([0xff, 0xd8, 0xff, 0xe0])), true);
  assert.equal(matchesMagic("image/png", bytes([0x89], "PNG", [0x0d, 0x0a])), true);
  assert.equal(matchesMagic("image/gif", bytes("GIF89a")), true);
  assert.equal(matchesMagic("image/webp", bytes("RIFF", [1, 2, 3, 4], "WEBP")), true);
  assert.equal(matchesMagic("audio/wav", bytes("RIFF", [1, 2, 3, 4], "WAVE")), true);
  assert.equal(matchesMagic("audio/wav", bytes("RIFF", [1, 2, 3, 4], "WEBP")), false);
  assert.equal(matchesMagic("audio/mp4", bytes([0, 0, 0, 0x20], "ftypM4A ")), true);
  assert.equal(matchesMagic("image/heic", bytes([0, 0, 0, 0x18], "ftypheic")), true);
  assert.equal(matchesMagic("audio/webm;codecs=opus", bytes([0x1a, 0x45, 0xdf, 0xa3])), true);
  assert.equal(matchesMagic("audio/ogg", bytes("OggS")), true);
  assert.equal(matchesMagic("audio/mpeg", bytes("ID3", [4])), true);
  assert.equal(matchesMagic("audio/mpeg", bytes([0xff, 0xfb, 0x90])), true);
  assert.equal(matchesMagic("audio/aac", bytes([0xff, 0xf1, 0x50])), true);
  assert.equal(matchesMagic("audio/aac", bytes([0xff, 0xfb])), false);
});

test("a JPEG body typed audio/mp4, or XHTML typed as audio, does not match", () => {
  assert.equal(matchesMagic("audio/mp4", bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])), false);
  assert.equal(matchesMagic("audio/x+xml", bytes("<html xmlns=")), false);
  assert.equal(matchesMagic("audio/mpeg", bytes("<?xml version")), false);
  assert.equal(matchesMagic("image/png", bytes([])), false);
  assert.equal(mediaFamily("image/svg+xml"), null);
});
