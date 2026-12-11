import { describe, expect, it } from "vitest";
import { NEUTRAL_COLOR, NO_LINKS, OUTPOST_NAMES, TERRAIN_NAMES, UNIT_NAMES, getOutpostSprite, getPlayerColor, getTerrainSprite, getUnitSprite } from "../sprite";

const ACROSS = { north: false, east: true, south: false, west: true };
const DOWN = { north: true, east: false, south: true, west: false };

describe("getPlayerColor", () => {
  it("gives each army a color of its own", () => {
    const colors = ["orange-star", "blue-moon", "green-earth", "yellow-comet", "black-hole"].map((name) => getPlayerColor(name, 0));

    expect(new Set(colors).size).toBe(5);
  });

  it("gives a player of an army with no color the color of its order, from the first again after the last", () => {
    expect(getPlayerColor("nope", 1)).toBe(getPlayerColor("nope", 5));
    expect(getPlayerColor("nope", 0)).not.toBe(getPlayerColor("nope", 1));
  });
});

describe("getTerrainSprite", () => {
  it.each(TERRAIN_NAMES)("draws %s as an svg 16 units square", (name) => {
    expect(getTerrainSprite(name, NO_LINKS)).toMatch(/^<svg viewBox="0 0 16 16"[^>]*>.*<\/svg>$/);
  });

  it("draws each terrain apart from the others", () => {
    expect(new Set(TERRAIN_NAMES.map((name) => getTerrainSprite(name, NO_LINKS))).size).toBe(TERRAIN_NAMES.length);
  });

  it("draws terrain it does not know as a plain", () => {
    expect(getTerrainSprite("lava", NO_LINKS)).toBe(getTerrainSprite("plain", NO_LINKS));
  });

  it.each(["road", "bridge", "river"])("draws a %s toward the sides it links, and across the square when it links none", (name) => {
    expect(getTerrainSprite(name, DOWN)).not.toBe(getTerrainSprite(name, ACROSS));
    expect(getTerrainSprite(name, NO_LINKS)).toBe(getTerrainSprite(name, ACROSS));
  });

  it("draws the terrain that joins no other the same, whatever it links", () => {
    expect(getTerrainSprite("woods", DOWN)).toBe(getTerrainSprite("woods", NO_LINKS));
  });
});

describe("getOutpostSprite", () => {
  it.each(OUTPOST_NAMES)("draws %s in the color of the player who holds it", (name) => {
    expect(getOutpostSprite(name, "#123456")).toContain('fill="#123456"');
    expect(getOutpostSprite(name, NEUTRAL_COLOR)).not.toContain('fill="#123456"');
  });

  it("draws each outpost apart from the others, and one it does not know as a plain building", () => {
    const sprites = [...OUTPOST_NAMES, "lab"].map((name) => getOutpostSprite(name, NEUTRAL_COLOR));

    expect(new Set(sprites).size).toBe(OUTPOST_NAMES.length + 1);
  });
});

describe("getUnitSprite", () => {
  it.each([
    ["infantry", "INF"],
    ["mid-tank", "MDT"],
    ["anti-air", "AA"],
    ["b-copter", "BCP"],
    ["battleship", "BSP"],
  ])("labels %s as %s, in the color of its player", (name, label) => {
    const sprite = getUnitSprite(name, "#123456", 100);

    expect(sprite).toContain(`>${label}</text>`);
    expect(sprite).toContain('fill="#123456"');
  });

  it("labels every unit of the game apart from the others", () => {
    const labels = UNIT_NAMES.map((name) => getUnitSprite(name, NEUTRAL_COLOR, 100).match(/>([A-Z]+)<\/text>/)![1]);

    expect(new Set(labels).size).toBe(UNIT_NAMES.length);
  });

  it("labels a unit it does not know with the first three letters of its name, as text", () => {
    expect(getUnitSprite("neotank", NEUTRAL_COLOR, 100)).toContain(">NEO</text>");
    expect(getUnitSprite("<b>", NEUTRAL_COLOR, 100)).toContain(">&#60;B&#62;</text>");
  });

  it("shows the health of a damaged unit in tenths, rounded up, and none at full health", () => {
    const healthOf = (health: number) => getUnitSprite("tank", NEUTRAL_COLOR, health).match(/>(\d+)<\/text>/)?.[1];

    expect(healthOf(100)).toBeUndefined();
    expect(healthOf(99)).toBe("10");
    expect(healthOf(40)).toBe("4");
    expect(healthOf(1)).toBe("1");
  });
});
