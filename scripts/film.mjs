/**
 * Films the shots of docs/video-script.md that need no account: real screen
 * recordings of the running app, 1920 x 1080, without sound.
 *
 *   npm run build && npx next start -p 3207
 *   FFMPEG=/path/to/ffmpeg CHROME_PATH=/path/to/chrome node scripts/film.mjs [shot ...]
 *
 * Writes video/shot-NN.mp4 and, when every shot was filmed, video/rough-cut.mp4.
 * Shots 11 (signed in) and 12 (terminal) are filmed by hand.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3207";
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const OUT = new URL("../video/", import.meta.url).pathname;
const only = process.argv.slice(2).map(Number);

/** A pointer the viewer can follow: headless browsers draw none. */
function pointer() {
  const add = () => {
    if (!document.body || document.getElementById("film-pointer")) return;
    const dot = document.createElement("div");
    dot.id = "film-pointer";
    dot.setAttribute("aria-hidden", "true");
    dot.style.cssText = "position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(200,155,84,.55);border:2px solid #161c1a;box-shadow:0 0 0 2px #efeadd;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s,scale .15s";
    document.body.append(dot);
    addEventListener("mousemove", (e) => { dot.style.opacity = "1"; dot.style.translate = `${e.clientX}px ${e.clientY}px`; }, true);
    addEventListener("mousedown", () => { dot.style.scale = "0.65"; }, true);
    addEventListener("mouseup", () => { dot.style.scale = "1"; }, true);
  };
  new MutationObserver(add).observe(document, { childList: true, subtree: true });
  add();
}

/** What a shot can do; every move is slow enough to follow. */
function hand(page) {
  let at = { x: 640, y: 420 };
  const wait = (s) => page.waitForTimeout(s * 1000);
  const move = async (to) => {
    const steps = Math.max(12, Math.round(Math.hypot(to.x - at.x, to.y - at.y) / 14));
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
      await page.mouse.move(at.x + (to.x - at.x) * e, at.y + (to.y - at.y) * e);
      await page.waitForTimeout(12);
    }
    at = to;
  };
  const scroll = (y, s = 1.4) => page.evaluate(([to, ms]) => new Promise((done) => {
    const from = window.scrollY;
    const start = performance.now();
    const step = (now) => {
      const k = Math.min((now - start) / ms, 1);
      window.scrollTo({ top: from + (to - from) * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2), behavior: "instant" });
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  }), [y, s * 1000]);
  /** Brings a part of the page to a height on the screen (0 top, 1 bottom). */
  const show = async (target, height = 0.45, s = 1.2) => {
    const box = await target.boundingBox();
    const y = await page.evaluate(() => window.scrollY);
    await scroll(Math.max(0, y + box.y + box.height / 2 - 720 * height), s);
  };
  const tap = async (target) => {
    let box = await target.boundingBox();
    if (box.y < 20 || box.y + box.height > 700) {
      await show(target, 0.55);
      box = await target.boundingBox();
    }
    await move({ x: box.x + Math.min(box.width / 2, 90), y: box.y + box.height / 2 });
    await wait(0.2);
    await page.mouse.down();
    await wait(0.1);
    await page.mouse.up();
  };
  const type = async (target, text) => {
    await tap(target);
    await page.keyboard.type(text, { delay: 55 });
  };
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
  return { page, wait, move, scroll, show, tap, type, button };
}

const open = (path) => async ({ page, wait }) => { await page.goto(BASE + path); await wait(2); };

async function startHouse({ page, button }) {
  await page.goto(`${BASE}/build`);
  await button("Start a new house").click();
  await page.getByLabel("What does the family call the house?").fill("Grandpa's house");
  await page.getByLabel("And what is your name?").fill("Sam");
}

async function addRoom({ page, wait, tap, type, button }, label, name, side, size) {
  await type(page.getByLabel(label), name);
  await tap(page.getByRole("button", { name: "Continue" }));
  await wait(0.4);
  if (side) { await tap(page.getByRole("button", { name: side })); await wait(0.4); }
  await tap(button(size));
  await wait(0.7);
}

/** `seconds` is the shot's length in the script; `before` happens off camera. */
const SHOTS = {
  1: { seconds: 12, live: true, run: async (h) => { await h.page.goto(`${BASE}/`); } },
  2: {
    seconds: 13, before: open("/"),
    run: async (h) => {
      const line = h.page.getByText("This one keeps both.");
      await h.wait(0.5);
      await h.show(line, 0.5, 6);
    },
  },
  3: {
    seconds: 12, before: open("/"),
    run: async (h) => { await h.wait(0.6); await h.tap(h.button(/^Kitchen,/)); await h.wait(4); const next = h.button(/^Next/); if (await next.count()) await h.tap(next); },
  },
  4: {
    seconds: 17, before: open("/"),
    run: async (h) => {
      await h.tap(h.page.getByRole("link", { name: "Walk through Teta Aida's house" }));
      await h.button("Start the walk").waitFor();
      await h.wait(1.2);
      await h.tap(h.button("Start the walk"));
      await h.wait(3.5);
      await h.tap(h.button("Next room"));
      await h.wait(1);
      await h.scroll(230);
    },
  },
  5: {
    seconds: 10, before: open("/demo?room=kitchen-teta"),
    run: async (h) => { await h.wait(1); await h.tap(h.button("As Karim remembers it")); await h.wait(4); await h.tap(h.button("As Mona remembers it")); },
  },
  6: {
    seconds: 14, before: open("/demo"),
    run: async (h) => {
      await h.tap(h.page.getByRole("tab", { name: "Layers" }));
      await h.wait(2);
      await h.tap(h.button(/^Kitchen/));
      await h.show(h.page.getByRole("heading", { name: "Kitchen" }).first(), 0.3);
      await h.wait(3);
      await h.show(h.page.getByText(/Only Teta Aida remembers/).first(), 0.55);
    },
  },
  7: {
    seconds: 6,
    before: async (h) => {
      await open("/demo")(h);
      await h.page.getByRole("tab", { name: "Layers" }).click();
      await h.wait(1);
      await h.show(h.page.getByText("What the family still disagrees on"), 0.25, 0.1);
    },
    run: async (h) => { await h.wait(1.5); await h.tap(h.button(/^Show .*The salon.* on the plan$/)); },
  },
  8: {
    seconds: 14, before: open("/demo"),
    run: async (h) => {
      const language = h.page.getByRole("combobox").first();
      const box = await language.boundingBox();
      await h.move({ x: box.x + 40, y: box.y + 22 });
      await language.selectOption("ar");
      await h.wait(1.8);
      await h.tap(h.page.getByRole("tab").nth(2));
      await h.wait(6);
      await h.show(h.page.getByText("nova-lite").first(), 0.6, 1.6);
    },
  },
  9: {
    seconds: 16, before: startHouse,
    run: async (h) => {
      await h.tap(h.button("Start with the first room"));
      await addRoom(h, "What is the first room when you come in from the front door?", "Hall", null, "Medium");
      await h.tap(h.button("Add another room"));
      await addRoom(h, "What other room do you remember?", "Kitchen", "To the left", "Medium");
      await h.tap(h.button("That's all the rooms"));
      const kitchen = h.page.getByRole("group").getByRole("button", { name: /^Kitchen,/ });
      await kitchen.waitFor();
      await h.wait(1);
      await h.tap(kitchen);
      await h.wait(0.8);
      const box = await kitchen.boundingBox();
      await h.move({ x: box.x + 3, y: box.y + box.height / 2 });
      await h.page.mouse.down();
      await h.move({ x: box.x - 60, y: box.y + box.height / 2 });
      await h.page.mouse.up();
    },
  },
  10: {
    seconds: 12,
    before: async (h) => {
      await startHouse(h);
      await h.button("Start with the first room").click();
      await addRoom(h, "What is the first room when you come in from the front door?", "Kitchen", null, "Medium");
      await h.button("That's all the rooms").click();
      await h.page.getByRole("tab", { name: "Walk" }).click();
      await h.button("Start the walk").click();
      await h.wait(1);
    },
    // The browser's stand-in microphone is recorded; the film has no sound.
    run: async (h) => {
      await h.tap(h.button(/Voice note$/));
      await h.wait(0.4);
      await h.tap(h.button("Record"));
      await h.wait(1.6);
      await h.tap(h.button("Stop"));
      await h.wait(0.3);
      await h.type(h.page.getByLabel("What is this recording about?"), "The whistle of the kettle.");
      await h.tap(h.page.getByRole("checkbox"));
      await h.tap(h.button("Save the memory"));
    },
  },
  13: {
    seconds: 9, before: async (h) => { await open("/")(h); await h.show(h.page.getByText("Start at the").last(), 0.45, 0.1); await h.wait(1); },
    run: async (h) => { await h.wait(1); const link = h.page.getByRole("link", { name: "Walk through the example" }).last(); const box = await link.boundingBox(); await h.move({ x: box.x + 120, y: box.y + 24 }); },
  },
};

const pad = (n) => String(n).padStart(2, "0");
function encode(args) {
  const done = spawnSync(FFMPEG, ["-v", "error", "-y", ...args], { encoding: "utf8" });
  if (done.status !== 0) throw new Error(done.stderr || String(done.error));
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ 
  executablePath: process.env.CHROME_PATH,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});
const filmed = [];
for (const [number, shot] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(Number(number))) continue;
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, locale: "en-US", permissions: ["microphone"] });
  await context.addInitScript(pointer);
  await context.addInitScript(() => localStorage.setItem("hwl.tour.seen", "1"));
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const h = hand(page);
  if (shot.before) await shot.before(h);
  const cdp = await context.newCDPSession(page);
  const frames = [];
  const dir = `${OUT}frames-${pad(number)}/`;
  mkdirSync(dir, { recursive: true });
  cdp.on("Page.screencastFrame", (e) => {
    const file = `${dir}${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(file, Buffer.from(e.data, "base64"));
    frames.push({ file, at: e.metadata.timestamp });
    void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId });
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080 });
  if (!shot.live) await page.waitForTimeout(150);
  let began = Date.now() / 1000;
  try {
    await shot.run(h);
    if (shot.live) began = (await page.evaluate(() => performance.timeOrigin + (performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0))) / 1000;
  } catch (error) {
    await page.screenshot({ path: `${OUT}failed-${pad(number)}.png` });
    console.log(`shot ${number} FAILED: ${error.message.split("\n")[0]}`);
    process.exitCode = 1;
  }
  const ran = Date.now() / 1000 - began;
  await page.waitForTimeout(Math.max(0.8, shot.seconds - ran) * 1000);
  const end = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await context.close();
  // The frame on screen when the shot began, then every later one, each held until the next.
  const first = Math.max(0, frames.findLastIndex((f) => f.at <= began));
  const kept = frames.slice(first).map((f, i) => ({ file: f.file, at: i === 0 ? began : f.at }));
  const list = kept.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (kept[i + 1]?.at ?? end) - f.at).toFixed(4)}`).join("\n");
  writeFileSync(`${dir}list.txt`, `${list}\nfile '${kept.at(-1).file}'\n`);
  const file = `${OUT}shot-${pad(number)}.mp4`;
  encode(["-f", "concat", "-safe", "0", "-i", `${dir}list.txt`, "-vf", "fps=30,scale=1920:1080,format=yuv420p", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-movflags", "+faststart", file]);
  rmSync(dir, { recursive: true });
  filmed.push(file);
  console.log(`shot ${number}: ${(end - began).toFixed(1)} s (script ${shot.seconds} s), action took ${ran.toFixed(1)} s, ${kept.length} frames`);
}
await browser.close();
if (!only.length && !process.exitCode) {
  const inOrder = filmed.sort();
  writeFileSync(`${OUT}cut.txt`, inOrder.map((f) => `file '${f}'`).join("\n"));
  encode(["-f", "concat", "-safe", "0", "-i", `${OUT}cut.txt`, "-c", "copy", `${OUT}rough-cut.mp4`]);
  rmSync(`${OUT}cut.txt`);
}
