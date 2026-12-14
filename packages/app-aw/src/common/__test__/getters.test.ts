import { type DefinitionKey } from "@tac-tics/api";
import type { MoveDefinition, MoveObject, TeamObject, TerrainObject, UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { getMoveCost, getTeammateIdsFromTeams, getUniqueFromObjects, getUnitAtPosition, getWinnerFromTeams } from "../getters";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const unit = (id: string, definition: string, x: number, y: number): UnitObject => ({
  identifier: { id, gameId: "g1" },
  definition: key("unit", definition),
  position: { x, y },
  moved: false,
  acted: false,
  health: 100,
  playerId: "p2",
  moveId: "walk",
  attackIds: ["gun"],
  transportId: undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId: undefined,
});

const terrain = (name: string, x: number, y: number): TerrainObject => ({
  identifier: { id: `${name}-${x}-${y}`, mapId: "m1" },
  definition: key("terrain", name),
  position: { x, y },
});

const moveOf = (costs: [string, number][], scope = "terrain"): MoveDefinition => ({
  definition: key("move", "walk"),
  destroyedWithoutFuel: false,
  cost: costs.map(([name, cost]) => ({ terrain: key(scope, name), cost })),
});

describe("getMoveCost", () => {
  const walking = moveOf([["plain", 1], ["woods", 2], ["mountain", 3]]);

  it("gives the cost of the entry for what the terrain is", () => {
    expect(getMoveCost(walking, terrain("plain", 1, 0))).toBe(1);
    expect(getMoveCost(walking, terrain("woods", 1, 0))).toBe(2);
    expect(getMoveCost(walking, terrain("mountain", 1, 0))).toBe(3);
  });

  it.each([
    ["no entries", moveOf([])],
    ["an entry for another terrain", moveOf([["woods", 2]])],
    ["an entry whose name is the terrain's but is not a terrain", moveOf([["plain", 1]], "unit")],
  ])("is undefined with %s", (_name, move) => {
    expect(getMoveCost(move, terrain("plain", 1, 0))).toBeUndefined();
  });

  it("gives the cost of an entry as it is, even when it is free or negative", () => {
    expect(getMoveCost(moveOf([["plain", 0]]), terrain("plain", 1, 0))).toBe(0);
    expect(getMoveCost(moveOf([["plain", -4]]), terrain("plain", 1, 0))).toBe(-4);
  });

  it("does not look at where the terrain is", () => {
    expect(getMoveCost(walking, terrain("woods", 99, -99))).toBe(2);
  });
});

const standing = (x: number, y: number, gameId = "g1", playerId = "p2"): UnitObject => ({
  ...unit("standing", "recon", x, y),
  identifier: { id: `standing-${x}-${y}`, gameId },
  playerId,
});

describe("getUnitAtPosition", () => {
  it("gives the unit at the position, out of several", () => {
    const there = standing(2, 3);
    expect(getUnitAtPosition([standing(0, 0), there, standing(5, 5)], { x: 2, y: 3 })).toBe(there);
  });

  it.each([[2, 4], [2, 2], [3, 3], [1, 3], [3, 2]])("gives nothing when the only unit is at (%i, %i), not at (2, 3)", (x, y) => {
    expect(getUnitAtPosition([standing(x, y)], { x: 2, y: 3 })).toBeUndefined();
  });

  it("gives nothing when there are no units", () => {
    expect(getUnitAtPosition([], { x: 2, y: 3 })).toBeUndefined();
  });

  it("compares the position alone, whatever the game or player of the unit", () => {
    const there = standing(2, 3, "g2", "p1");
    expect(getUnitAtPosition([there], { x: 2, y: 3 })).toBe(there);
  });

  it("gives the transporter on its square, not a unit it holds, which is off the map", () => {
    const transported = { ...standing(-1, -1), identifier: { id: "transported", gameId: "g1" } };
    const transporter = standing(2, 3);
    expect(getUnitAtPosition([transported, transporter], { x: 2, y: 3 })).toBe(transporter);
  });
});

/** The move `id` of the unit `unitId`, with `fuel` left. */
const fuelOf = (unitId: string, fuel: number, id = "move-1"): MoveObject => ({ identifier: { id, gameId: "g1", unitId }, definition: key("move", "foot"), fuel });

describe("getUniqueFromObjects", () => {
  it("keeps the first object of each id and unit, in the order of the list", () => {
    expect(getUniqueFromObjects([fuelOf("u1", 99), fuelOf("u2", 70), fuelOf("u1", 10)])).toEqual([fuelOf("u1", 99), fuelOf("u2", 70)]);
  });

  it("tells apart the objects of the same id of other units, and the objects of other ids of the same unit", () => {
    const moves = [fuelOf("u1", 99), fuelOf("u2", 99), fuelOf("u1", 99, "move-2")];
    expect(getUniqueFromObjects(moves)).toEqual(moves);
  });

  it("gives nothing for no objects", () => {
    expect(getUniqueFromObjects([])).toEqual([]);
  });
});

/** The team `id` of the game, with the players of `playerIds` on it. */
const teamOf = (id: string, playerIds: string[]): TeamObject => ({ identifier: { id, gameId: "g1" }, definition: key("team", "2-player"), playerIds });

describe("getTeammateIdsFromTeams", () => {
  it("gives the ids of the players on the player's team, the player among them", () => {
    expect(getTeammateIdsFromTeams([teamOf("a", ["p1", "p3"]), teamOf("b", ["p2", "p4"])], "p3")).toEqual(["p1", "p3"]);
  });

  it("gives the player alone when they are on no team, as in a free-for-all", () => {
    expect(getTeammateIdsFromTeams([], "p1")).toEqual(["p1"]);
    expect(getTeammateIdsFromTeams([teamOf("b", ["p2"])], "p1")).toEqual(["p1"]);
  });
});

describe("getWinnerFromTeams", () => {
  const teams = [teamOf("a", ["p1", "p3"]), teamOf("b", ["p2", "p4"])];

  it("gives the team of the players left once they are all on it, even one of them alone", () => {
    expect(getWinnerFromTeams(teams, ["p1", "p3"])).toEqual({ playerId: undefined, teamId: "a" });
    expect(getWinnerFromTeams(teams, ["p4"])).toEqual({ playerId: undefined, teamId: "b" });
  });

  it("gives the only player left in a free-for-all", () => {
    expect(getWinnerFromTeams([], ["p2"])).toEqual({ playerId: "p2", teamId: undefined });
  });

  it("gives no winner while players on more than one team, or more than one player of a free-for-all, are left, nor when none are", () => {
    expect(getWinnerFromTeams(teams, ["p1", "p2"])).toBeUndefined();
    expect(getWinnerFromTeams([], ["p1", "p2"])).toBeUndefined();
    expect(getWinnerFromTeams(teams, [])).toBeUndefined();
  });
});
