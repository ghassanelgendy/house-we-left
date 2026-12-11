import { test } from "node:test";
import assert from "node:assert/strict";
import { demoHouse } from "../../demo/house.ts";
import { bounds } from "../geometry/rect.ts";
import { escapeXml, planToSvg, svgViewBox } from "./svg.ts";
import type { Plan } from "./types.ts";

const plan: Plan = {
  rooms: [
    { key: "hall", name: "Hall", kind: "hall", x: 0, y: 0, w: 4, h: 4 },
    { key: "kitchen", name: "Tom & Jerry's <kitchen>", kind: "kitchen", x: 4, y: 0, w: 5, h: 4 },
    { key: "salon", name: "الصالون \"الكبير\"", kind: "living", x: 0, y: 4, w: 9, h: 5 },
  ],
  openings: [
    { id: "e", type: "entrance", a: "hall", b: null, wall: "w", offset: 0.5 },
    { id: "d1", type: "door", a: "hall", b: "kitchen", wall: "e", offset: 0.5 },
    { id: "w1", type: "window", a: "salon", b: null, wall: "s", offset: 0.5 },
  ],
};

/**
 * A small well-formedness check without a DOM: every tag is closed in order,
 * attributes are quoted, and no raw "<" or bare "&" is left in text.
 */
function assertWellFormed(xml: string): void {
  const stack: string[] = [];
  const tag = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/y;
  let i = 0;
  while (i < xml.length) {
    const lt = xml.indexOf("<", i);
    const text = xml.slice(i, lt < 0 ? xml.length : lt);
    assert.doesNotMatch(text, /&(?!(amp|lt|gt|quot|apos);)/, `bare & in text: ${text}`);
    assert.doesNotMatch(text, />/, `raw > in text: ${text}`);
    if (lt < 0) break;
    tag.lastIndex = lt;
    const m = tag.exec(xml);
    assert.ok(m, `malformed tag near: ${xml.slice(lt, lt + 60)}`);
    const [whole, closing, name, attrs, selfClosing] = m;
    assert.doesNotMatch(attrs ?? "", /&(?!(amp|lt|gt|quot|apos);)/, `bare & in attributes of <${name}>`);
    if (closing) assert.equal(stack.pop(), name, `</${name}> closes the wrong tag`);
    else if (!selfClosing) stack.push(name as string);
    i = lt + whole.length;
  }
  assert.deepEqual(stack, [], "every tag is closed");
}

const viewBoxOf = (svg: string) => (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? "").split(" ").map(Number);

test("escapeXml covers the five XML specials and drops control characters", () => {
  assert.equal(escapeXml(`<a href="x">Tom & 'Jerry'</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jerry&apos;&lt;/a&gt;");
  assert.equal(escapeXml("a\u0000b\u0007c\td"), "abc\td");
  assert.equal(escapeXml("بيت تيتا"), "بيت تيتا");
});

test("planToSvg makes a well-formed standalone document", () => {
  const svg = planToSvg(plan, { title: `Teta's "house" <1> & more`, locale: "en" });
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, / dir="ltr"/);
  assert.match(svg, / width="[\d.]+mm" height="[\d.]+mm"/);
  assert.match(svg, /<\/svg>$/);
  assertWellFormed(svg);
  assert.match(svg, /Teta&apos;s &quot;house&quot; &lt;1&gt; &amp; more/);
  assert.doesNotMatch(svg, /<1>/);
});

test("room names are escaped, Arabic survives, and each room has one label", () => {
  const svg = planToSvg(plan, { locale: "ar" });
  assertWellFormed(svg);
  const labels = [...svg.matchAll(/<text class="room"[^>]*>(.*?)<\/text>/g)];
  assert.equal(labels.length, plan.rooms.length);
  assert.ok(svg.includes("Tom &amp; Jerry&apos;s"));
  assert.ok(svg.includes("&lt;kitchen&gt;"));
  assert.ok(svg.includes("الصالون") && svg.includes("&quot;الكبير&quot;"));
  assert.match(svg, /direction="rtl" xml:lang="ar"/);
});

test("labels replace room names by key", () => {
  const svg = planToSvg(plan, { labels: { hall: "الصالة", nowhere: "x" } });
  assert.ok(svg.includes("الصالة"));
  assert.ok(!svg.includes(">Hall<"));
});

test("the viewBox is the plan's bounds with its margin, plus a band for the title", () => {
  const expected = svgViewBox(bounds(plan.rooms));
  const plain = viewBoxOf(planToSvg(plan));
  assert.deepEqual(plain, [expected.x, expected.y, expected.w, expected.h]);
  const titled = viewBoxOf(planToSvg(plan, { title: "A house" }));
  assert.equal(titled[0], expected.x);
  assert.equal(titled[2], expected.w);
  assert.ok((titled[1] as number) < expected.y);
  assert.equal((titled[1] as number) + (titled[3] as number), expected.y + expected.h);
});

test("doors, windows and the entrance are drawn", () => {
  const svg = planToSvg(plan);
  assert.match(svg, /<g class="openings">[\s\S]*A[\d.]+ [\d.]+ 0 0 [01]/, "door swing arc");
  assert.match(svg, /Z" fill="#161c1a"><title>The entrance|Z" fill="#161c1a"><title>/, "entrance triangle");
  assert.equal([...svg.matchAll(/<path d="/g)].length, plan.rooms.length + plan.openings.length);
});

test("the demo house prints within an A4 page and an empty plan still makes a file", () => {
  for (const version of demoHouse.versions) {
    const svg = planToSvg(version.plan, { title: demoHouse.title });
    assertWellFormed(svg);
    const width = Number(/width="([\d.]+)mm"/.exec(svg)?.[1]);
    const height = Number(/height="([\d.]+)mm"/.exec(svg)?.[1]);
    assert.ok(width > 0 && width <= 186 && height > 0 && height <= 200, `${width} x ${height}`);
  }
  const empty = planToSvg({ rooms: [], openings: [] });
  assertWellFormed(empty);
});
