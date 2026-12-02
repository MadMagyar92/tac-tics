import type { OutpostObject, TerrainObject } from "@tac-tics/api-aw";

const BLANK = " ";
const UNKNOWN = "?";

const SYMBOLS = new Map([
  ["airport", "A"],
  ["bridge", "#"],
  ["city", "C"],
  ["factory", "B"],
  ["headquarters", "H"],
  ["mountain", "^"],
  ["plain", " "],
  ["port", "P"],
  ["reef", "*"],
  ["river", "r"],
  ["road", "="],
  ["sea", "~"],
  ["shoal", ","],
  ["woods", "f"],
]);

/**
 * Renders the terrain of a game, as the responses of `/map/:mapId/terrain` and `/game/:gameId/outpost` give it together, as one line of ASCII for each row of the map.
 * The grid is as wide and as tall as the farthest terrain, each square is a symbol of its definition, and a square that has no terrain is blank.
 */
export function renderTerrain(terrain: (TerrainObject | OutpostObject)[]): string {
  const width = terrain.reduce((farthest, { position }) => Math.max(farthest, position.x + 1), 0);
  const height = terrain.reduce((farthest, { position }) => Math.max(farthest, position.y + 1), 0);
  const rows = Array.from({ length: height }, () => Array<string>(width).fill(BLANK));

  for (const { definition, position } of terrain) {
    rows[position.y][position.x] = SYMBOLS.get(definition.name) ?? UNKNOWN;
  }
  return rows.map((row) => row.join(" ")).join("\n");
}
