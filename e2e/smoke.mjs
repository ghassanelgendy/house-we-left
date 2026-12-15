#!/usr/bin/env node
/**
 * End-to-end smoke test, run against `next start` with NO backend (no
 * AMPLIFY_* variables). It does not start the server itself:
 *
 *   npm run build && npx next start -p 3000 & node e2e/smoke.mjs
 *
 * Every check runs twice: at 390x844 with touch, and at 1280x800. Each
 * viewport gets a fresh browser context, so nothing is left behind. Prints
 * PASS or FAIL per check and viewport, and exits non-zero on any FAIL.
 *
 * A check also fails when the page logs a console error, or when a request
 * fails or answers 4xx/5xx, unless that check expects it (the 404 page).
 *
 * Environment: BASE_URL (default http://localhost:3000); CHROME_PATH, the
 * Chrome or Chromium binary to use when the installed Chrome (channel
 * "chrome") cannot be launched; HEADED=1 to watch it run.
 */
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const TIMEOUT_MS = 15_000;

const VIEWPORTS = [
  { label: "390x844 touch", options: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3, reducedMotion: "reduce" } },
  { label: "1280x800", options: { viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" } },
];

/* ------------------------------------------------------------------ runner */

const results = [];

/** Problems seen by the browser while the current check runs. */
let problems = [];
/** URL substrings the current check expects to answer 4xx/5xx. */
let expected = [];

function isExpected(url) {
  return expected.some((part) => url.includes(part));
}

function watch(context) {
  context.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const where = msg.location()?.url ?? "";
    if (where && isExpected(where)) return;
    // Chrome reports an expected 404 document as a console error without a location.
    if (/status of 404/.test(msg.text()) && expected.length > 0) return;
    problems.push(`console error: ${msg.text()}${where ? ` (${where})` : ""}`);
  });
  context.on("weberror", (err) => problems.push(`page error: ${err.error().message}`));
  context.on("response", (res) => {
    if (res.status() >= 400 && !isExpected(res.url())) problems.push(`HTTP ${res.status()} ${res.url()}`);
  });
  context.on("requestfailed", (req) => {
    const why = req.failure()?.errorText ?? "";
    // A navigation or a prefetch cut short by the next navigation is not a fault.
    if (why.includes("ERR_ABORTED")) return;
    if (isExpected(req.url())) return;
    problems.push(`request failed: ${req.url()} ${why}`);
  });
}

async function check(viewport, name, fn) {
  problems = [];
  expected = [];
  let error = null;
  try {
    await fn();
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // Strips the colour codes in Playwright's call log.
    error = message.replace(/\u001b\[\d+m/g, "").split("\n").slice(0, 3).join(" | ");
  }
  // Late console errors from the step just taken still count against it.
  await new Promise((r) => setTimeout(r, 150));
  const found = [...problems];
  problems = [];
  expected = [];
  const ok = error === null && found.length === 0;
  results.push({ viewport, name, ok });
  console.log(`${ok ? "PASS" : "FAIL"} [${viewport}] ${name}`);
  if (error) console.log(`       ${error}`);
  for (const p of found) console.log(`       ${p}`);
  return ok;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** A tap on a touch screen, a click otherwise. */
async function press(locator, touch) {
  await locator.scrollIntoViewIfNeeded();
  if (touch) await locator.tap();
  else await locator.click();
}

async function launch() {
  const headless = process.env.HEADED !== "1";
  try {
    return await chromium.launch({ channel: "chrome", headless });
  } catch (e) {
    if (!process.env.CHROME_PATH) throw e;
    return chromium.launch({ executablePath: process.env.CHROME_PATH, headless });
  }
}

/* ---------------------------------------------------------------- helpers */

/** Names stored in a ZIP file's central directory. */
function zipNames(bytes) {
  const names = [];
  // The end-of-central-directory record is in the last 22 + 65535 bytes.
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (bytes.readUInt32LE(i) !== 0x06054b50) continue;
    const count = bytes.readUInt16LE(i + 10);
    let at = bytes.readUInt32LE(i + 16);
    for (let n = 0; n < count; n++) {
      if (bytes.readUInt32LE(at) !== 0x02014b50) break;
      const nameLen = bytes.readUInt16LE(at + 28);
      const extraLen = bytes.readUInt16LE(at + 30);
      const commentLen = bytes.readUInt16LE(at + 32);
      names.push(bytes.toString("utf8", at + 46, at + 46 + nameLen));
      at += 46 + nameLen + extraLen + commentLen;
    }
    break;
  }
  return names;
}

/** The room heading while walking: the first heading in the tab panel. */
const roomHeading = (page) => page.locator("#house-panel h2").first();

async function openTab(page, name, touch) {
  const tab = page.getByRole("tab", { name, exact: true });
  await press(tab, touch);
  await tab.and(page.locator('[aria-selected="true"]')).waitFor();
}

/* ----------------------------------------------------------------- checks */

async function landing(page, touch) {
  const res = await page.goto(`${BASE}/`);
  assert(res?.status() === 200, `/ answered ${res?.status()}`);
  const h1 = (await page.locator("h1").first().textContent())?.replace(/\s+/g, " ").trim();
  assert(h1 === "The house is gone. Walk through it.", `h1 is "${h1}"`);

  const stage = page.getByRole("complementary", { name: "Teta (grandma) Aida's house, a live example" });
  const kitchen = stage.getByRole("button", { name: /^Kitchen,/ });
  await press(kitchen, touch);
  await page.waitForFunction(() => document.querySelector("aside[data-walk]")?.getAttribute("data-walk") === "on");
  const pane = stage.locator('[aria-live="polite"]');
  assert((await pane.getAttribute("aria-hidden")) !== "true", "the memory pane is still hidden after the tap");
  await pane.getByText("Teta Aida", { exact: false }).first().waitFor({ state: "visible" });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 0, `the page scrolls sideways by ${overflow}px`);

  // Readable without script: the server HTML already has the words.
  const html = await (await fetch(`${BASE}/`)).text();
  const text = html.replace(/<[^>]*>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, " ");
  assert(text.includes("The house is gone. Walk through it."), "the server HTML lacks the h1 text");
  assert(text.includes("Teta Aida"), 'the server HTML lacks "Teta Aida"');
}

async function arabic(context, page) {
  await context.addCookies([{ name: "hwl_locale", value: "ar", url: BASE }]);
  try {
    await page.goto(`${BASE}/`);
    const html = page.locator("html");
    assert((await html.getAttribute("dir")) === "rtl", `html dir is ${await html.getAttribute("dir")}`);
    assert((await html.getAttribute("lang")) === "ar", `html lang is ${await html.getAttribute("lang")}`);
    const svg = page.locator('aside svg[aria-label="مخطط البيت"]').first();
    await svg.waitFor();
    assert((await svg.getAttribute("dir")) === "ltr", `the plan svg dir is ${await svg.getAttribute("dir")}`);
  } finally {
    await context.clearCookies();
  }
}

async function demoWalk(page, touch) {
  await page.goto(`${BASE}/demo`);
  await press(page.getByRole("button", { name: "Start the walk" }), touch);
  const heading = roomHeading(page);
  await heading.filter({ hasText: "Entrance hall" }).waitFor();

  await press(page.getByRole("button", { name: "Next room" }), touch);
  await heading.filter({ hasNotText: "Entrance hall" }).waitFor();
  const room = (await heading.textContent())?.trim();
  assert(room && room !== "Entrance hall", `the room heading did not change (${room})`);

  await press(page.getByRole("button", { name: "As Karim remembers it" }), touch);
  await page.locator("#house-panel p", { hasText: "As Karim remembers it" }).first().waitFor();
  const after = (await heading.textContent())?.trim();
  assert(after === room, `switching to Karim changed the room from "${room}" to "${after}"`);

  await openTab(page, "Layers", touch);
  const plan = page.getByRole("group", { name: "Floor plan of the house" });
  await press(plan.getByRole("button", { name: "Kitchen", exact: true }), touch);
  await page.locator("#house-panel").getByText(/3 of 5 remember/).waitFor();

  await openTab(page, "How it started", touch);
  await press(page.getByRole("button", { name: "Replay drawing" }), touch);
  // The status appears once the last of the staggered rooms is shown.
  await page.getByRole("status").filter({ hasText: "7 rooms drawn." }).waitFor();
}

async function demoKeep(page, touch) {
  await page.goto(`${BASE}/demo`);
  await openTab(page, "Keep", touch);
  const panel = page.locator("#house-panel");
  await panel.getByRole("link", { name: "Open the page to print" }).waitFor();
  const download = panel.getByRole("button", { name: "Download everything" });
  await download.waitFor();
  assert((await panel.getByRole("button", { name: /Delete/ }).count()) === 0, "the demo offers a Delete button");
  assert((await panel.getByRole("heading", { name: "Delete this house" }).count()) === 0, "the demo shows a delete section");

  const [file] = await Promise.all([page.waitForEvent("download"), press(download, touch)]);
  assert(file.suggestedFilename().endsWith(".zip"), `the download is named ${file.suggestedFilename()}`);
  const path = await file.path();
  const bytes = await readFile(path);
  assert(bytes.subarray(0, 2).toString("latin1") === "PK", "the download does not start with PK");
  const names = zipNames(bytes);
  assert(names.some((n) => n === "house.json" || n.endsWith("/house.json")), `house.json is not in the ZIP (${names.join(", ")})`);
}

/** Builds a house through the wizard; returns its title and address. */
async function buildHouse(page, touch, title) {
  await page.goto(`${BASE}/build`);
  await press(page.getByRole("button", { name: "Start a new house" }), touch);
  await page.getByLabel("What does the family call the house?").fill(title);
  await page.getByLabel("And what is your name?").fill("Smoke");
  await press(page.getByRole("button", { name: "Start with the first room" }), touch);

  const medium = page.getByRole("button", { name: "Medium", exact: true });
  const another = page.getByRole("button", { name: "Add another room" });
  const cont = page.getByRole("button", { name: "Continue" });

  await page.getByLabel("What is the first room when you come in from the front door?").fill("Hall");
  await press(cont, touch);
  await press(medium, touch);

  await press(another, touch);
  await page.getByLabel("What other room do you remember?").fill("Kitchen");
  await press(cont, touch);
  await press(page.getByRole("button", { name: "To the left" }), touch);
  await press(medium, touch);

  await press(another, touch);
  await page.getByLabel("What other room do you remember?").fill("Bedroom");
  await press(cont, touch);
  await press(page.getByRole("button", { name: "Hall", exact: true }), touch);
  await press(page.getByRole("button", { name: "To the right" }), touch);
  await press(medium, touch);

  await page.getByText("3 rooms so far.").waitFor();
  await press(page.getByRole("button", { name: "That's all the rooms" }), touch);
  await page.waitForURL(/\/build\/[^/]+$/, { timeout: TIMEOUT_MS });
  return page.url();
}

async function buildOwn(page, touch, house) {
  house.url = await buildHouse(page, touch, house.title);
  const plan = page.getByRole("group", { name: "The floor plan. Choose a room to change it." });
  for (const name of ["Hall", "Kitchen", "Bedroom"]) {
    await plan.getByRole("button", { name: new RegExp(`^${name},`) }).waitFor();
  }

  const bedroom = plan.getByRole("button", { name: /^Bedroom,/ });
  const xOf = () => bedroom.locator("rect").first().getAttribute("x");
  const before = await xOf();
  await bedroom.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() =>
    document.querySelector('[role="group"] [aria-label^="Bedroom,"]')?.getAttribute("aria-pressed") === "true");
  await page.keyboard.press("ArrowRight");
  await page.getByRole("status").filter({ hasText: "Bedroom moved right." }).waitFor();
  const moved = await xOf();
  assert(moved !== before, `the bedroom did not move (x ${before})`);
  await page.getByRole("status").filter({ hasText: /^Saved$/ }).waitFor();

  await page.reload();
  await bedroom.waitFor();
  const reloaded = await xOf();
  assert(reloaded === moved, `the move did not persist: x ${reloaded} after reload, ${moved} before`);
}

async function memory(page, touch, house) {
  assert(house.url, "no local house (the build check failed)");
  const text = `A smoke-test memory ${house.stamp}`;
  await page.goto(house.url);
  await openTab(page, "Walk", touch);
  await press(page.getByRole("button", { name: "Start the walk" }), touch);
  await press(page.getByRole("button", { name: "+ Note" }), touch);
  const written = page.getByRole("radio", { name: "Written memory" });
  if (!(await written.isChecked())) await press(written, touch);
  await page.getByLabel("What do you remember here?").fill(text);
  await press(page.getByRole("button", { name: "Save the memory" }), touch);
  const pin = page.locator("#house-panel").getByText(text);
  await pin.waitFor();

  await page.reload();
  await page.getByRole("tab", { name: "Walk", selected: true }).waitFor();
  // The walk may resume where it was; only start it when the button is offered.
  const restart = page.getByRole("button", { name: "Start the walk" });
  if (await restart.isVisible()) await press(restart, touch);
  await pin.waitFor();

  await press(page.getByRole("button", { name: /^Delete this memory from/ }), touch);
  await press(page.getByRole("button", { name: "Delete it", exact: true }), touch);
  await pin.waitFor({ state: "detached" });
  await page.getByText("Nobody has added a memory here yet").waitFor();
}

async function deleteHouse(page, touch, house) {
  assert(house.url, "no local house (the build check failed)");
  await page.goto(house.url);
  await openTab(page, "Keep", touch);
  await press(page.getByRole("button", { name: "Delete this house…" }), touch);
  await page.locator("#house-panel form input[type=text]").fill(house.title);
  await press(page.getByRole("button", { name: "Delete it for good" }), touch);
  await page.waitForURL(`${BASE}/build`, { timeout: TIMEOUT_MS });
  await page.getByRole("heading", { name: "Rebuild a house" }).waitFor();
  // The list is read from the browser's storage after the first paint.
  await page.waitForTimeout(500);
  assert((await page.getByRole("link", { name: house.title }).count()) === 0, "the house is still listed on /build");
  await page.goto(house.url);
  await page.getByRole("heading", { name: "This house isn't in this browser" }).waitFor();
}

async function pages(page) {
  const privacy = await page.goto(`${BASE}/privacy`);
  assert(privacy?.status() === 200, `/privacy answered ${privacy?.status()}`);
  await page.getByRole("heading", { level: 1 }).waitFor();

  expected = ["/does-not-exist"];
  const missing = await page.goto(`${BASE}/does-not-exist`);
  assert(missing?.status() === 404, `/does-not-exist answered ${missing?.status()}`);
  await page.getByRole("heading", { name: "There is no page here" }).waitFor();
  const demo = page.getByRole("link", { name: "Walk through the example house" });
  assert((await demo.getAttribute("href")) === "/demo", `the 404 page links to ${await demo.getAttribute("href")}`);
  expected = [];

  const icon = await fetch(`${BASE}/icon.svg`);
  assert(icon.status === 200, `/icon.svg answered ${icon.status}`);

  const health = await fetch(`${BASE}/api/health`);
  assert(health.status === 200 || health.status === 503, `/api/health answered ${health.status}`);
  assert((health.headers.get("content-type") ?? "").includes("application/json"), "/api/health is not JSON");
  const body = await health.json();
  assert(typeof body.ok === "boolean", "/api/health JSON has no ok field");
}

/* ------------------------------------------------------------------- main */

async function main() {
  try {
    await fetch(`${BASE}/`);
  } catch {
    console.error(`Nothing answers at ${BASE}. Start the app first: npm run build && npx next start -p 3000`);
    process.exit(2);
  }

  const browser = await launch();
  try {
    for (const { label, options } of VIEWPORTS) {
      const context = await browser.newContext({ ...options, acceptDownloads: true, baseURL: BASE });
      context.setDefaultTimeout(TIMEOUT_MS);
      watch(context);
      const page = await context.newPage();
      const touch = options.hasTouch === true;
      const stamp = `${Date.now()}-${label.split(" ")[0]}`;
      const house = { title: `Smoke house ${stamp}`, stamp, url: null };

      await check(label, "1 landing: h1, Kitchen tap shows Teta Aida, no sideways scroll, text in server HTML", () => landing(page, touch));
      await check(label, '2 Arabic: dir="rtl" lang="ar", plan svg dir="ltr"', () => arabic(context, page));
      await check(label, "3 demo walk: next room, Karim keeps the room, Layers 3 of 5, 7 rooms drawn", () => demoWalk(page, touch));
      await check(label, "4 demo keep: print and download, no delete, ZIP has house.json", () => demoKeep(page, touch));
      await check(label, "5 build: wizard with 3 rooms, keyboard move announced and persisted", () => buildOwn(page, touch, house));
      await check(label, "6 memory: add a written memory, survives reload, delete inline", () => memory(page, touch, house));
      await check(label, "7 delete the local house via Keep", () => deleteHouse(page, touch, house));
      await check(label, "8 pages: /privacy, 404 page, /icon.svg, /api/health", () => pages(page));

      await context.close();
    }
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
