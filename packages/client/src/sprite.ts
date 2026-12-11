/**
 * The sides of a square whose neighbors its terrain joins, such as a road that runs on into the road beside it.
 */
export type Links = {
  north: boolean;
  east: boolean;
  south: boolean;
  west: boolean;
};

export const NO_LINKS: Links = { north: false, east: false, south: false, west: false };

export const TERRAIN_NAMES = ["plain", "woods", "mountain", "road", "bridge", "river", "sea", "shoal", "reef"];
export const OUTPOST_NAMES = ["city", "factory", "airport", "port", "headquarters"];
export const UNIT_NAMES = [
  "infantry", "mech", "recon", "apc", "anti-air", "tank", "mid-tank", "artillery", "rockets",
  "missile", "t-copter", "b-copter", "fighter", "bomber", "lander", "cruiser", "sub", "battleship",
];

export const NEUTRAL_COLOR = "#a3a7ad";

const PLAYER_COLORS = new Map([
  ["orange-star", "#e8632b"],
  ["blue-moon", "#3a78d6"],
  ["green-earth", "#3c9d4a"],
  ["yellow-comet", "#d6a516"],
  ["black-hole", "#5d4b72"],
]);
const ORDER_COLORS = ["#e0533d", "#3a78d6", "#3c9d4a", "#d6a516"];

const GRASS = "#8ccf5f";
const GRASS_DARK = "#6bb043";
const WATER = "#3d8fd9";
const WATER_LIGHT = "#7fbcef";
const WATER_DARK = "#2b6fb5";
const SAND = "#efd58c";
const SAND_DARK = "#d4b25a";
const ROCK = "#8f7a6c";
const ROCK_LIGHT = "#c9b8aa";
const SNOW = "#f4f6f8";
const TREE = "#2e7d32";
const TREE_LIGHT = "#4caf50";
const TREE_DARK = "#1b5e20";
const TRUNK = "#6d4c2f";
const ROAD = "#dccca3";
const ROAD_EDGE = "#b29c6a";
const WOOD = "#a87443";
const WOOD_DARK = "#74502f";
const TARMAC = "#7b8087";
const INK = "#20262e";
const WHITE = "#ffffff";

const UNIT_LABELS = new Map([
  ["infantry", "INF"], ["mech", "MCH"], ["recon", "RCN"], ["apc", "APC"], ["anti-air", "AA"], ["tank", "TNK"],
  ["mid-tank", "MDT"], ["artillery", "ART"], ["rockets", "RKT"], ["missile", "MSL"], ["t-copter", "TCP"], ["b-copter", "BCP"],
  ["fighter", "FTR"], ["bomber", "BMR"], ["lander", "LND"], ["cruiser", "CRS"], ["sub", "SUB"], ["battleship", "BSP"],
]);

const UNIT_ICONS = new Map([
  ["infantry", "soldier"], ["mech", "soldier"], ["recon", "wheels"], ["rockets", "wheels"], ["missile", "wheels"], ["apc", "treads"],
  ["anti-air", "treads"], ["tank", "treads"], ["mid-tank", "treads"], ["artillery", "treads"], ["t-copter", "copter"], ["b-copter", "copter"],
  ["fighter", "plane"], ["bomber", "plane"], ["lander", "boat"], ["cruiser", "boat"], ["sub", "boat"], ["battleship", "boat"],
]);

/**
 * Get the color of a player, from the name of its definition, or else from its order in the game.
 * Every army has a color of its own, and a player of an army with none takes the color of its order.
 *
 * @param name the name of the player's definition, such as `orange-star`
 * @param order the order of the player in the game, from 0
 * @returns the color, as a CSS hex color
 */
export function getPlayerColor(name: string, order: number): string {
  return PLAYER_COLORS.get(name) ?? ORDER_COLORS[order % ORDER_COLORS.length];
}

/**
 * Get the sprite of a square of terrain, as SVG markup, from the name of its definition and the neighbors it joins.
 * Roads, bridges and rivers run toward each side they link, or across the square when they link none, and any other name gives a plain.
 *
 * @param name the name of the terrain's definition, such as `woods`
 * @param links the sides of the square whose neighbors the terrain joins
 * @returns the sprite, an `<svg>` 16 units square
 */
export function getTerrainSprite(name: string, links: Links): string {
  switch (name) {
    case "woods":
      return drawSprite(drawPlain() + drawTree(4, 4) + drawTree(12, 6) + drawTree(6, 12));
    case "mountain":
      return drawSprite(drawPlain() + drawMountain());
    case "road":
      return drawSprite(drawPlain() + drawPath(links, ROAD, ROAD_EDGE));
    case "bridge":
      return drawSprite(drawSea() + drawBridge(links));
    case "river":
      return drawSprite(drawPlain() + drawPath(links, WATER, WATER_DARK));
    case "sea":
      return drawSprite(drawSea());
    case "shoal":
      return drawSprite(drawShoal());
    case "reef":
      return drawSprite(drawSea() + drawRock(3, 4) + drawRock(10, 8) + drawRock(5, 12));
    default:
      return drawSprite(drawPlain());
  }
}

/**
 * Get the sprite of an outpost, as SVG markup, from the name of its definition and the color of the player who holds it.
 * Any name it does not know gives a plain building, and an outpost no player holds takes {@link NEUTRAL_COLOR}.
 *
 * @param name the name of the outpost's definition, such as `factory`
 * @param color the color of the player who holds the outpost
 * @returns the sprite, an `<svg>` 16 units square
 */
export function getOutpostSprite(name: string, color: string): string {
  const dark = shadeColor(color, 0.65);
  switch (name) {
    case "city":
      return drawSprite(drawPlain() + drawCity(color, dark));
    case "factory":
      return drawSprite(drawPlain() + drawFactory(color, dark));
    case "airport":
      return drawSprite(drawPlain() + drawAirport(color, dark));
    case "port":
      return drawSprite(drawPlain() + drawPort(color, dark));
    case "headquarters":
      return drawSprite(drawPlain() + drawHeadquarters(color, dark));
    default:
      return drawSprite(drawPlain() + drawRect(4, 5, 8, 9, color) + drawRect(4, 4, 8, 1, dark));
  }
}

/**
 * Get the sprite of a unit, as SVG markup: a badge in the color of its player, with an icon and a label for its kind.
 * A unit below full health shows its health in tenths, rounded up, as the badge in its corner.
 *
 * @param name the name of the unit's definition, such as `tank`
 * @param color the color of the unit's player
 * @param health the unit's health, from 0 to 100
 * @returns the sprite, an `<svg>` 16 units square
 */
export function getUnitSprite(name: string, color: string, health: number): string {
  const dark = shadeColor(color, 0.6);
  const label = UNIT_LABELS.get(name) ?? name.slice(0, 3).toUpperCase();
  const badge = `<rect x="1" y="1" width="14" height="14" rx="2.5" fill="${color}" stroke="${dark}" stroke-width="1"/>`;
  const text = `<text x="8" y="14" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="4" font-weight="700" fill="${WHITE}">${escapeText(label)}</text>`;
  return drawSprite(badge + drawUnitIcon(UNIT_ICONS.get(name), dark) + text + drawHealth(health));
}

function drawSprite(body: string): string {
  return `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">${body}</svg>`;
}

function drawRect(x: number, y: number, width: number, height: number, fill: string): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`;
}

function drawPolygon(points: string, fill: string): string {
  return `<polygon points="${points}" fill="${fill}"/>`;
}

function drawPlain(): string {
  const tufts = [[2, 3], [10, 2], [6, 10], [12, 11], [3, 13]];
  return drawRect(0, 0, 16, 16, GRASS) + tufts.map(([x, y]) => drawRect(x, y, 1, 2, GRASS_DARK) + drawRect(x + 1, y + 1, 1, 1, GRASS_DARK)).join("");
}

function drawTree(x: number, y: number): string {
  return drawRect(x - 2, y - 3, 4, 1, TREE)
    + drawRect(x - 3, y - 2, 6, 3, TREE)
    + drawRect(x - 2, y - 2, 2, 1, TREE_LIGHT)
    + drawRect(x - 2, y + 1, 4, 1, TREE_DARK)
    + drawRect(x - 1, y + 2, 2, 2, TRUNK);
}

function drawMountain(): string {
  return drawPolygon("1,15 8,2 8,15", ROCK_LIGHT) + drawPolygon("8,2 15,15 8,15", ROCK) + drawPolygon("8,2 5.5,7 8,6 10.5,7", SNOW);
}

function drawPath(links: Links, fill: string, edge: string): string {
  const open = hasLinks(links) ? links : { north: false, east: true, south: false, west: true };
  return drawRect(5, 5, 6, 6, fill)
    + (open.north ? drawRect(5, 0, 6, 5, fill) + drawRect(5, 0, 1, 5, edge) + drawRect(10, 0, 1, 5, edge) : drawRect(5, 5, 6, 1, edge))
    + (open.south ? drawRect(5, 11, 6, 5, fill) + drawRect(5, 11, 1, 5, edge) + drawRect(10, 11, 1, 5, edge) : drawRect(5, 10, 6, 1, edge))
    + (open.west ? drawRect(0, 5, 5, 6, fill) + drawRect(0, 5, 5, 1, edge) + drawRect(0, 10, 5, 1, edge) : drawRect(5, 5, 1, 6, edge))
    + (open.east ? drawRect(11, 5, 5, 6, fill) + drawRect(11, 5, 5, 1, edge) + drawRect(11, 10, 5, 1, edge) : drawRect(10, 5, 1, 6, edge));
}

function hasLinks({ north, east, south, west }: Links): boolean {
  return north || east || south || west;
}

function drawSea(): string {
  const waves = [[2, 4, 3], [9, 3, 4], [5, 9, 3], [11, 11, 3], [1, 13, 2]];
  return drawRect(0, 0, 16, 16, WATER) + waves.map(([x, y, width]) => drawRect(x, y, width, 1, WATER_LIGHT)).join("");
}

function drawBridge({ north, east, south, west }: Links): string {
  const planks = [1, 4, 7, 10, 13];
  if ((north || south) && !(east || west)) {
    return drawRect(4, 0, 8, 16, WOOD) + drawRect(4, 0, 1, 16, WOOD_DARK) + drawRect(11, 0, 1, 16, WOOD_DARK)
      + planks.map((y) => drawRect(5, y, 6, 1, WOOD_DARK)).join("");
  }
  return drawRect(0, 4, 16, 8, WOOD) + drawRect(0, 4, 16, 1, WOOD_DARK) + drawRect(0, 11, 16, 1, WOOD_DARK)
    + planks.map((x) => drawRect(x, 5, 1, 6, WOOD_DARK)).join("");
}

function drawShoal(): string {
  const grains = [[3, 5], [8, 7], [12, 4], [5, 11], [11, 12]];
  return drawRect(0, 0, 16, 16, SAND) + drawRect(0, 0, 16, 3, WATER) + drawRect(0, 3, 16, 1, WATER_LIGHT)
    + grains.map(([x, y]) => drawRect(x, y, 1, 1, SAND_DARK)).join("");
}

function drawRock(x: number, y: number): string {
  return drawRect(x, y, 3, 2, ROCK) + drawRect(x, y, 1, 1, ROCK_LIGHT) + drawRect(x + 1, y + 2, 2, 1, WATER_DARK);
}

function drawCity(color: string, dark: string): string {
  const windows = [[4, 6], [6, 6], [4, 9], [6, 9], [10, 9], [12, 9]];
  return drawRect(3, 5, 5, 9, color) + drawRect(3, 4, 5, 1, dark)
    + drawRect(9, 8, 5, 6, color) + drawRect(9, 7, 5, 1, dark)
    + windows.map(([x, y]) => drawRect(x, y, 1, 1, WHITE)).join("")
    + drawRect(2, 14, 13, 1, INK);
}

function drawFactory(color: string, dark: string): string {
  return drawRect(11, 2, 2, 6, dark)
    + drawRect(2, 8, 12, 6, color)
    + drawPolygon("2,8 5,5 5,8 8,5 8,8 11,5 11,8", dark)
    + drawRect(7, 10, 2, 4, INK)
    + drawRect(3, 10, 2, 1, WHITE) + drawRect(11, 10, 2, 1, WHITE)
    + drawRect(1, 14, 14, 1, INK);
}

function drawAirport(color: string, dark: string): string {
  return drawRect(0, 11, 16, 3, TARMAC) + drawRect(2, 12, 2, 1, WHITE) + drawRect(7, 12, 2, 1, WHITE) + drawRect(12, 12, 2, 1, WHITE)
    + drawRect(3, 4, 3, 7, color) + drawRect(2, 2, 5, 2, dark) + drawRect(3, 3, 3, 1, WATER_LIGHT)
    + drawRect(8, 7, 6, 4, color) + drawPolygon("8,7 11,5 14,7", dark);
}

function drawPort(color: string, dark: string): string {
  return drawRect(0, 11, 16, 5, WATER) + drawRect(2, 13, 3, 1, WATER_LIGHT) + drawRect(10, 14, 3, 1, WATER_LIGHT)
    + drawRect(0, 10, 16, 1, WOOD_DARK) + drawRect(0, 9, 16, 1, WOOD)
    + drawRect(2, 4, 6, 5, color) + drawRect(2, 3, 6, 1, dark) + drawRect(4, 6, 2, 3, INK)
    + drawRect(10, 2, 1, 7, dark) + drawRect(10, 2, 5, 1, dark) + drawRect(14, 3, 1, 3, INK);
}

function drawHeadquarters(color: string, dark: string): string {
  return drawRect(7, 0, 1, 4, INK) + drawRect(8, 0, 4, 2, color)
    + drawRect(2, 8, 3, 6, color) + drawRect(11, 8, 3, 6, color)
    + drawRect(5, 4, 6, 10, color) + drawRect(4, 3, 8, 1, dark) + drawRect(2, 7, 3, 1, dark) + drawRect(11, 7, 3, 1, dark)
    + drawRect(7, 6, 2, 2, WHITE) + drawRect(7, 11, 2, 3, INK)
    + drawRect(1, 14, 14, 1, INK);
}

function drawUnitIcon(icon: string | undefined, dark: string): string {
  switch (icon) {
    case "soldier":
      return drawRect(7, 2, 2, 2, WHITE) + drawRect(6, 4, 4, 3, WHITE) + drawRect(6, 7, 1, 3, WHITE) + drawRect(9, 7, 1, 3, WHITE) + drawRect(11, 3, 1, 5, WHITE);
    case "treads":
      return drawRect(5, 3, 4, 2, WHITE) + drawRect(9, 3, 5, 1, WHITE) + drawRect(3, 5, 10, 2, WHITE)
        + drawRect(2, 7, 12, 3, INK) + [3, 6, 9, 12].map((x) => drawRect(x, 8, 1, 1, WHITE)).join("");
    case "wheels":
      return drawRect(8, 3, 4, 2, WHITE) + drawRect(2, 5, 12, 3, WHITE) + drawRect(3, 5, 4, 1, dark)
        + [4, 11].map((x) => drawRect(x - 1, 8, 3, 2, INK) + drawRect(x, 8, 1, 1, WHITE)).join("");
    case "copter":
      return drawRect(3, 2, 10, 1, WHITE) + drawRect(7, 3, 1, 2, WHITE) + drawRect(5, 5, 6, 3, WHITE) + drawRect(11, 6, 3, 1, WHITE) + drawRect(5, 9, 6, 1, WHITE);
    case "plane":
      return drawRect(7, 2, 2, 8, WHITE) + drawRect(3, 5, 10, 2, WHITE) + drawRect(5, 9, 6, 1, WHITE);
    case "boat":
      return drawRect(8, 2, 1, 3, WHITE) + drawRect(6, 4, 4, 3, WHITE) + drawPolygon("2,7 14,7 12,10 4,10", WHITE);
    default:
      return drawPolygon("8,2 12,6 8,10 4,6", WHITE);
  }
}

function drawHealth(health: number): string {
  if (health >= 100) {
    return "";
  }
  const tenths = Math.max(0, Math.ceil(health / 10));
  return `<rect x="10" y="0" width="6" height="6" rx="1" fill="${INK}"/>`
    + `<text x="13" y="4.9" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="5" font-weight="700" fill="${WHITE}">${tenths}</text>`;
}

function shadeColor(color: string, factor: number): string {
  const value = Number.parseInt(color.slice(1), 16);
  const channels = [value >> 16, (value >> 8) & 0xff, value & 0xff].map((channel) => Math.round(channel * factor));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function escapeText(text: string): string {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
