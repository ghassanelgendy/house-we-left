import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { demoHouse } from "../../demo/house.ts";
import { houseToLayeredSvg } from "./layeredSvg.ts";
import { escapeXml } from "./svg.ts";

describe("houseToLayeredSvg", () => {
  it("renders all versions with member colors and legend", () => {
    const house = demoHouse;
    const svg = houseToLayeredSvg(house, "en");
    assert.ok(svg.startsWith("<svg "));
    assert.ok(svg.includes(escapeXml(house.title)));
    assert.ok(svg.includes("#e6c05a"));
    assert.ok(svg.includes("#7fa8ea"));
    assert.ok(svg.includes("WHOSE VERSION IS WHICH COLOR"));
  });

  it("supports Arabic RTL direction", () => {
    const house = demoHouse;
    const svg = houseToLayeredSvg(house, "ar");
    assert.ok(svg.includes('dir="rtl"'));
  });
});
