import { type DefinitionKey } from "@tac-tics/api";
import type {
  GameObject,
  OutpostObject,
  TerrainObject,
  TransportObject,
  UnitObject,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { inMoveRange, isTransported, isVisibleTo, sameGame } from "../validators";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

describe("sameGame", () => {
  const game: GameObject = { identifier: { id: "g1" }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1", winId: undefined };
  const outpostIn = (gameId: string): OutpostObject => ({ identifier: { id: "outpost-1", gameId }, definition: key("outpost", "city"), position: { x: 0, y: 0 }, playerId: undefined, deployId: undefined });
  const terrainOn = (mapId: string): TerrainObject => ({ identifier: { id: "terrain-1", mapId }, definition: key("terrain", "plain"), position: { x: 0, y: 0 } });

  it("is true for an outpost of the game, and for the static terrain of the map of the game", () => {
    expect(sameGame(game, outpostIn("g1"))).toBe(true);
    expect(sameGame(game, terrainOn("m1"))).toBe(true);
  });

  it("is false for an outpost of another game, even one played on the same map", () => {
    expect(sameGame(game, outpostIn("g2"))).toBe(false);
  });

  it("is false for the static terrain of another map", () => {
    expect(sameGame(game, terrainOn("m2"))).toBe(false);
  });

  it("does not take the id of the game for the id of a map, nor the other way around", () => {
    expect(sameGame(game, outpostIn("m1"))).toBe(false);
    expect(sameGame(game, terrainOn("g1"))).toBe(false);
  });
});

const unit = (id: string, definition: string, x: number, y: number): UnitObject => ({
  identifier: { id, gameId: "g1" },
  definition: key("unit", definition),
  position: { x, y },
  moved: false,
  acted: false,
  health: 100,
  playerId: id === "attacker" ? "p1" : "p2",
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

const walker = (x: number, y: number): UnitObject => unit("walker", "walker", x, y);

describe("inMoveRange", () => {
  it.each([[6, 5], [4, 5], [5, 6], [5, 4]])("is true for the terrain at (%i, %i), next to (5, 5)", (x, y) => {
    expect(inMoveRange(walker(5, 5), terrain("plain", x, y))).toBe(true);
  });

  it.each([[5, 5], [7, 5], [5, 3], [6, 6], [4, 4], [8, 8], [0, 0]])("is false for the terrain at (%i, %i), which is not next to (5, 5)", (x, y) => {
    expect(inMoveRange(walker(5, 5), terrain("plain", x, y))).toBe(false);
  });

  it("does not look at what the terrain is", () => {
    expect(inMoveRange(walker(0, 0), terrain("ice", 1, 0))).toBe(true);
  });
});

/** The transport of the transporter, holding the units `unitIds`. */
const transportOf = (...unitIds: string[]): TransportObject => ({
  identifier: { id: "transport-1", gameId: "g1", unitId: "transporter" },
  definition: key("transport", "apc"),
  unitIds,
});

describe("isTransported", () => {
  it("is true for a unit that a transport in the list holds", () => {
    expect(isTransported([transportOf("rider")], "rider")).toBe(true);
    expect(isTransported([transportOf(), transportOf("other", "rider")], "rider")).toBe(true);
  });

  it.each([
    ["no transports", []],
    ["only transports that hold nothing", [transportOf(), transportOf()]],
    ["only transports that hold other units", [transportOf("other")]],
  ])("is false with %s", (_name, transports) => {
    expect(isTransported(transports, "rider")).toBe(false);
  });

  it("is false for a transporter itself, whose transport holds units but which is not held", () => {
    expect(isTransported([transportOf("rider")], "transporter")).toBe(false);
  });
});

describe("isVisibleTo", () => {
  /** The unit `id` of `playerId` at (`x`, `y`), in stealth when `stealthy` says so. */
  const at = (id: string, playerId: string, x: number, y: number, stealthy = false): UnitObject => ({
    identifier: { id, gameId: "g1" },
    definition: key("unit", "sub"),
    position: { x, y },
    moved: false,
    acted: false,
    health: 100,
    playerId,
    moveId: "move-1",
    attackIds: [],
    transportId: undefined,
    captureId: undefined,
    supplyId: undefined,
    stealthId: stealthy ? "stealth-1" : undefined,
  });

  it("is true for a unit that is not in stealth, wherever it is", () => {
    expect(isVisibleTo(at("sub", "p2", 9, 9), ["p1"], [at("tank", "p1", 0, 0)])).toBe(true);
  });

  it("is true for a unit of the player's own in stealth", () => {
    expect(isVisibleTo(at("sub", "p1", 9, 9, true), ["p1"], [])).toBe(true);
  });

  it("is true for a unit in stealth next to a unit of the player, on any side", () => {
    for (const [x, y] of [[4, 5], [6, 5], [5, 4], [5, 6]]) {
      expect(isVisibleTo(at("sub", "p2", 5, 5, true), ["p1"], [at("tank", "p1", x, y)]), `${x},${y}`).toBe(true);
    }
  });

  it("is false for a unit in stealth that no unit of the player is next to, even one on a corner or two squares off, or one of another player next to it", () => {
    const units = [at("tank", "p1", 6, 6), at("recon", "p1", 7, 5), at("ally", "p3", 4, 5)];

    expect(isVisibleTo(at("sub", "p2", 5, 5, true), ["p1"], units)).toBe(false);
  });

  it("is true for a unit in stealth next to a unit of a teammate, and for a teammate's own unit in stealth, since a team shares what it sees", () => {
    expect(isVisibleTo(at("sub", "p2", 5, 5, true), ["p1", "p3"], [at("tank", "p3", 4, 5)])).toBe(true);
    expect(isVisibleTo(at("sub", "p3", 9, 9, true), ["p1", "p3"], [])).toBe(true);
  });
});
