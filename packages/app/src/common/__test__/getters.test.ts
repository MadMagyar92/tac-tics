import { type DefinitionKey, type MapOutpostDefinition, type MapUnitDefinition, type MovementDefinition, type OffenseDefinition, type PlayerObject, type TerrainObject, type UnitObject } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { getAttackDamage, getMoveCost, getPlayerFromTurn, getPlayersFromMap, getUnitAtPosition } from "../getters";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const unit = (id: string, definition: string, x: number, y: number): UnitObject => ({
  identifier: { id, gameId: "g1" },
  definition: key("unit", definition),
  position: { x, y },
  moved: false,
  acted: false,
  health: 100,
  playerId: "p2",
  movementId: "walk",
  offenseIds: ["gun"],
  transportId: undefined,
});

const definition = (damage = [{ unit: key("unit", "recon"), damage: 50 }]): OffenseDefinition => ({
  definition: key("offense", "gun"),
  ammoMax: 9,
  rangeMin: 1,
  rangeMax: 1,
  damage,
});

const recon = (x: number, y: number) => unit("target", "recon", x, y);

describe("getAttackDamage", () => {
  it("gives the damage of the entry for what the target is", () => {
    expect(getAttackDamage(definition(), recon(1, 0))).toBe(50);
  });

  it("picks the entry for the target among several", () => {
    const damage = [{ unit: key("unit", "infantry"), damage: 10 }, { unit: key("unit", "recon"), damage: 85 }, { unit: key("unit", "tank"), damage: 55 }];
    expect(getAttackDamage(definition(damage), recon(1, 0))).toBe(85);
    expect(getAttackDamage(definition(damage), unit("target", "infantry", 1, 0))).toBe(10);
    expect(getAttackDamage(definition(damage), unit("target", "tank", 1, 0))).toBe(55);
  });

  it.each([
    ["no entries", []],
    ["an entry for another unit", [{ unit: key("unit", "infantry"), damage: 50 }]],
    ["an entry whose name is the target's but is not a unit", [{ unit: key("terrain", "recon"), damage: 50 }]],
  ])("is undefined with %s", (_name, damage) => {
    expect(getAttackDamage(definition(damage), recon(1, 0))).toBeUndefined();
  });

  it("gives the damage of an entry as it is, even when it does nothing or would heal", () => {
    expect(getAttackDamage(definition([{ unit: key("unit", "recon"), damage: 0 }]), recon(1, 0))).toBe(0);
    expect(getAttackDamage(definition([{ unit: key("unit", "recon"), damage: -5 }]), recon(1, 0))).toBe(-5);
    expect(getAttackDamage(definition([{ unit: key("unit", "recon"), damage: 1 }]), recon(1, 0))).toBe(1);
  });

  it("does not look at where the target is", () => {
    expect(getAttackDamage(definition(), recon(99, 99))).toBe(50);
  });
});

const terrain = (name: string, x: number, y: number): TerrainObject => ({
  identifier: { id: `${name}-${x}-${y}`, mapId: "m1" },
  definition: key("terrain", name),
  position: { x, y },
});

const movementOf = (costs: [string, number][], scope = "terrain"): MovementDefinition => ({
  definition: key("movement", "walk"),
  cost: costs.map(([name, cost]) => ({ terrain: key(scope, name), cost })),
});

describe("getMoveCost", () => {
  const walking = movementOf([["plain", 1], ["woods", 2], ["mountain", 3]]);

  it("gives the cost of the entry for what the terrain is", () => {
    expect(getMoveCost(walking, terrain("plain", 1, 0))).toBe(1);
    expect(getMoveCost(walking, terrain("woods", 1, 0))).toBe(2);
    expect(getMoveCost(walking, terrain("mountain", 1, 0))).toBe(3);
  });

  it.each([
    ["no entries", movementOf([])],
    ["an entry for another terrain", movementOf([["woods", 2]])],
    ["an entry whose name is the terrain's but is not a terrain", movementOf([["plain", 1]], "unit")],
  ])("is undefined with %s", (_name, movement) => {
    expect(getMoveCost(movement, terrain("plain", 1, 0))).toBeUndefined();
  });

  it("gives the cost of an entry as it is, even when it is free or negative", () => {
    expect(getMoveCost(movementOf([["plain", 0]]), terrain("plain", 1, 0))).toBe(0);
    expect(getMoveCost(movementOf([["plain", -4]]), terrain("plain", 1, 0))).toBe(-4);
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
    const loaded = { ...standing(-1, -1), identifier: { id: "loaded", gameId: "g1" } };
    const transporter = standing(2, 3);
    expect(getUnitAtPosition([loaded, transporter], { x: 2, y: 3 })).toBe(transporter);
  });
});

const playerOf = (id: string, order: number, gameId = "g1"): PlayerObject => ({
  identifier: { id, gameId },
  definition: key("player", "orange-star"),
  order,
  funds: 1000,
});

describe("getPlayerFromTurn", () => {
  it("gives the player whose order is the turn, out of several", () => {
    const second = playerOf("p2", 2);
    expect(getPlayerFromTurn([playerOf("p1", 1), second, playerOf("p3", 3)], 2)).toBe(second);
  });

  it("gives nothing when no player has the turn's order", () => {
    expect(getPlayerFromTurn([playerOf("p1", 1), playerOf("p2", 2)], 3)).toBeUndefined();
  });

  it("gives nothing when there are no players", () => {
    expect(getPlayerFromTurn([], 1)).toBeUndefined();
  });

  it("compares the order alone, whatever the game of the player", () => {
    const other = playerOf("p1", 1, "g2");
    expect(getPlayerFromTurn([other], 1)).toBe(other);
  });
});

/** The outposts of the kind `definition` on a map, held by the player `player`, or by nobody when it is not given. */
const outpostsOf = (definition: string, player?: string): MapOutpostDefinition => ({
  definition: key("outpost", definition),
  positions: [{ x: 0, y: 0 }],
  player: player === undefined ? undefined : key("player", player),
});

/** The units of the kind `definition` on a map, of the player `player`. */
const unitsOf = (definition: string, player: string): MapUnitDefinition => ({
  definition: key("unit", definition),
  positions: [{ x: 0, y: 0 }],
  player: key("player", player),
});

describe("getPlayersFromMap", () => {
  it("gives the players of the outposts and units, in the order they first hold one", () => {
    expect(getPlayersFromMap([outpostsOf("headquarters", "blue-moon"), unitsOf("tank", "orange-star"), outpostsOf("city", "green-earth")])).toEqual([
      key("player", "blue-moon"),
      key("player", "orange-star"),
      key("player", "green-earth"),
    ]);
  });

  it("gives each player once, however much it holds", () => {
    expect(getPlayersFromMap([outpostsOf("headquarters", "orange-star"), outpostsOf("city", "orange-star"), unitsOf("tank", "orange-star")])).toEqual([key("player", "orange-star")]);
  });

  it("leaves out the outposts nobody holds", () => {
    expect(getPlayersFromMap([outpostsOf("city"), outpostsOf("factory", "blue-moon"), outpostsOf("city")])).toEqual([key("player", "blue-moon")]);
  });

  it("gives nothing when nothing is held", () => {
    expect(getPlayersFromMap([])).toEqual([]);
    expect(getPlayersFromMap([outpostsOf("city")])).toEqual([]);
  });

  it("tells apart players of the same name in another scope", () => {
    const stray: MapUnitDefinition = { ...unitsOf("tank", "orange-star"), player: key("unit", "orange-star") };
    expect(getPlayersFromMap([unitsOf("tank", "orange-star"), stray])).toEqual([key("player", "orange-star"), key("unit", "orange-star")]);
  });

  it("copies the keys, so the players do not share them with the map", () => {
    const placement = outpostsOf("headquarters", "orange-star");
    expect(getPlayersFromMap([placement])[0]).not.toBe(placement.player);
  });
});
