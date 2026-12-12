import type { OutpostObject, TerrainObject, UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { getRowsFromObjects } from "../grid";

const terrainOf = (name: string, x: number, y: number): TerrainObject => ({
  identifier: { id: `terrain-${x}-${y}`, mapId: "map-1" },
  definition: { scope: "terrain", name },
  position: { x, y },
});

const outpostOf = (name: string, x: number, y: number): OutpostObject => ({
  identifier: { id: `outpost-${x}-${y}`, gameId: "game-1" },
  definition: { scope: "outpost", name },
  position: { x, y },
  playerId: "player-1",
  deployId: undefined,
});

const unitOf = (name: string, x: number, y: number): UnitObject => ({
  identifier: { id: `unit-${x}-${y}`, gameId: "game-1" },
  definition: { scope: "unit", name },
  position: { x, y },
  moved: false,
  acted: false,
  health: 100,
  playerId: "player-1",
  moveId: "move-1",
  attackIds: [],
  transportId: undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId: undefined,
});

/** The names of the terrain of each row of `rows`, with `-` for a square that has none. */
const namesOf = (rows: ReturnType<typeof getRowsFromObjects>) => rows.map((row) => row.map(({ terrain }) => terrain?.definition.name ?? "-"));

describe("getRowsFromObjects", () => {
  it("gives no rows for a game with no terrain and no outposts", () => {
    expect(getRowsFromObjects([], [], [unitOf("tank", 0, 0)])).toEqual([]);
  });

  it("makes the grid as wide and as tall as the farthest terrain or outpost, with a square for each position, in rows of y, each in order of x", () => {
    const rows = getRowsFromObjects([terrainOf("sea", 2, 0)], [outpostOf("city", 0, 1)], []);

    expect(rows.map((row) => row.map(({ position }) => `${position.x},${position.y}`))).toEqual([["0,0", "1,0", "2,0"], ["0,1", "1,1", "2,1"]]);
    expect(namesOf(rows)).toEqual([["-", "-", "sea"], ["-", "-", "-"]]);
  });

  it("puts the terrain or the outpost at its position, and the unit on it", () => {
    const rows = getRowsFromObjects([terrainOf("plain", 0, 0)], [outpostOf("factory", 1, 0)], [unitOf("tank", 1, 0)]);

    expect(rows[0][0]).toMatchObject({ terrain: { definition: { name: "plain" } }, outpost: undefined, unit: undefined });
    expect(rows[0][1]).toMatchObject({ terrain: undefined, outpost: { definition: { name: "factory" } }, unit: { definition: { name: "tank" } } });
  });

  it("puts a unit off the grid, such as one a transporter holds, on no square", () => {
    const rows = getRowsFromObjects([terrainOf("plain", 0, 0)], [], [unitOf("infantry", -1, -1), unitOf("infantry", 1, 0), unitOf("infantry", 0, 1)]);

    expect(rows.flat().map(({ unit }) => unit)).toEqual([undefined]);
  });

  it("links a road to the roads and bridges beside it, and a river to the rivers and bridges beside it, and nothing else", () => {
    const rows = getRowsFromObjects(
      [terrainOf("road", 1, 0), terrainOf("plain", 0, 1), terrainOf("road", 1, 1), terrainOf("bridge", 2, 1), terrainOf("river", 1, 2), terrainOf("river", 2, 2)],
      [],
      [],
    );

    expect(rows[1][1].links).toEqual({ north: true, east: true, south: false, west: false });
    expect(rows[1][2].links).toEqual({ north: false, east: false, south: false, west: true });
    expect(rows[2][1].links).toEqual({ north: false, east: true, south: false, west: false });
    expect(rows[2][2].links).toEqual({ north: true, east: false, south: false, west: true });
  });

  it("links no terrain but roads, bridges and rivers, and no square that has none", () => {
    const rows = getRowsFromObjects([terrainOf("plain", 0, 0), terrainOf("plain", 1, 0), terrainOf("road", 0, 1)], [outpostOf("city", 1, 1)], []);

    expect(rows[0][0].links).toEqual({ north: false, east: false, south: false, west: false });
    expect(rows[1][1].links).toEqual({ north: false, east: false, south: false, west: false });
  });
});
