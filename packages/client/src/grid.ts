import type { OutpostObject, TerrainObject, UnitObject } from "@tac-tics/api-aw";
import { type Links, NO_LINKS } from "./sprite.js";

export type Position = TerrainObject["position"];

/**
 * One square of the grid of a game: the static terrain or the outpost at its position, the unit on it, if any, and the neighbors its terrain joins.
 */
export type Square = {
  position: Position;
  terrain: TerrainObject | undefined;
  outpost: OutpostObject | undefined;
  unit: UnitObject | undefined;
  links: Links;
};

const JOINS = new Map([
  ["road", ["road", "bridge"]],
  ["bridge", ["road", "bridge"]],
  ["river", ["river", "bridge"]],
]);

/**
 * Lay the squares of a game out in rows, each with the terrain or outpost at its position, the unit on it, and the neighbors its terrain joins.
 * The grid is as wide and as tall as the farthest terrain or outpost, and a unit off the grid, such as one a transporter holds, is on no square.
 *
 * @param terrain the static terrain of the game's map
 * @param outposts the outposts of the game
 * @param units the units of the game
 * @returns the squares, one row for each `y`, each row in order of `x`
 */
export function getRowsFromObjects(terrain: TerrainObject[], outposts: OutpostObject[], units: UnitObject[]): Square[][] {
  const grounds = [...terrain, ...outposts];
  const width = grounds.reduce((farthest, { position }) => Math.max(farthest, position.x + 1), 0);
  const height = grounds.reduce((farthest, { position }) => Math.max(farthest, position.y + 1), 0);
  const rows: Square[][] = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({ position: { x, y }, terrain: undefined, outpost: undefined, unit: undefined, links: NO_LINKS })),
  );

  for (const square of terrain) {
    rows[square.position.y][square.position.x].terrain = square;
  }
  for (const outpost of outposts) {
    rows[outpost.position.y][outpost.position.x].outpost = outpost;
  }
  for (const unit of units.filter(({ position }) => isOnGrid(rows, position))) {
    rows[unit.position.y][unit.position.x].unit = unit;
  }
  return rows.map((row) => row.map((square) => ({ ...square, links: getLinksAt(rows, square.position) })));
}

function isOnGrid(rows: Square[][], { x, y }: Position): boolean {
  return y >= 0 && y < rows.length && x >= 0 && x < rows[y].length;
}

function getLinksAt(rows: Square[][], { x, y }: Position): Links {
  const names = JOINS.get(rows[y][x].terrain?.definition.name ?? "") ?? [];
  return {
    north: hasTerrainAt(rows, { x, y: y - 1 }, names),
    east: hasTerrainAt(rows, { x: x + 1, y }, names),
    south: hasTerrainAt(rows, { x, y: y + 1 }, names),
    west: hasTerrainAt(rows, { x: x - 1, y }, names),
  };
}

function hasTerrainAt(rows: Square[][], position: Position, names: string[]): boolean {
  const name = isOnGrid(rows, position) ? rows[position.y][position.x].terrain?.definition.name : undefined;
  return name !== undefined && names.includes(name);
}
