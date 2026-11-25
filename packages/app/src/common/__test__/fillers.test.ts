import { type DefinitionKey, Scope } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import {
  fillNewGame,
  fillNewMap,
  fillNewMovement,
  fillNewOffense,
  fillNewOutpost,
  fillNewPlayer,
  fillNewTerrain,
  fillNewTransport,
  fillNewUnit,
  generateGameId,
  generateId,
  generateMapId,
  generateMovementId,
  generateOffenseId,
  generateOutpostId,
  generatePlayerId,
  generateTerrainId,
  generateTransportId,
  generateUnitId,
} from "../fillers";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

describe("fillNewMovement", () => {
  it("gives the movement of the unit, in its game, with the fuel it starts with", () => {
    expect(fillNewMovement("g1", "unit-1", "movement-1", key("movement", "foot"), 99)).toEqual({
      identifier: { id: "movement-1", gameId: "g1", unitId: "unit-1" },
      definition: key("movement", "foot"),
      fuel: 99,
    });
  });

  it("copies the key, so the movement does not share it", () => {
    const foot = key("movement", "foot");
    expect(fillNewMovement("g1", "unit-1", "movement-1", foot, 99).definition).not.toBe(foot);
  });
});

describe("fillNewOffense", () => {
  it("gives the offense of the unit, in its game, with the ammo it starts with", () => {
    expect(fillNewOffense("g1", "unit-1", "offense-1", key("offense", "rifle"), 9)).toEqual({
      identifier: { id: "offense-1", gameId: "g1", unitId: "unit-1" },
      definition: key("offense", "rifle"),
      ammo: 9,
    });
  });

  it("copies the key, so the offense does not share it", () => {
    const rifle = key("offense", "rifle");
    expect(fillNewOffense("g1", "unit-1", "offense-1", rifle, 9).definition).not.toBe(rifle);
  });
});

describe("fillNewTransport", () => {
  it("gives the transport of the unit, in its game, holding no units", () => {
    expect(fillNewTransport("g1", "unit-1", "transport-1", key("transport", "apc"))).toEqual({
      identifier: { id: "transport-1", gameId: "g1", unitId: "unit-1" },
      definition: key("transport", "apc"),
      unitIds: [],
    });
  });

  it("copies the key, so the transport does not share it", () => {
    const apc = key("transport", "apc");
    expect(fillNewTransport("g1", "unit-1", "transport-1", apc).definition).not.toBe(apc);
  });
});

describe("fillNewUnit", () => {
  it("gives the unit of the player, in its game, at full health, neither moved nor acted", () => {
    expect(fillNewUnit("g1", "p1", "unit-1", key("unit", "infantry"), "movement-1", ["offense-1", "offense-2"], undefined, { x: 1, y: 5 })).toEqual({
      identifier: { id: "unit-1", gameId: "g1" },
      definition: key("unit", "infantry"),
      position: { x: 1, y: 5 },
      moved: false,
      acted: false,
      health: 100,
      playerId: "p1",
      movementId: "movement-1",
      offenseIds: ["offense-1", "offense-2"],
      transportId: undefined,
    });
  });

  it("gives a transporter the transport it is given", () => {
    expect(fillNewUnit("g1", "p1", "unit-1", key("unit", "apc"), "movement-1", [], "transport-1", { x: 1, y: 5 })).toHaveProperty("transportId", "transport-1");
  });

  it("copies the key and the position, so the unit does not share them", () => {
    const infantry = key("unit", "infantry");
    const position = { x: 1, y: 5 };
    const unit = fillNewUnit("g1", "p1", "unit-1", infantry, "movement-1", [], undefined, position);
    expect(unit.definition).not.toBe(infantry);
    expect(unit.position).not.toBe(position);
  });
});

describe("fillNewMap", () => {
  it("gives the map of the map definition", () => {
    expect(fillNewMap("map-1", key("map", "spann-island"))).toEqual({ identifier: { id: "map-1" }, definition: key("map", "spann-island") });
  });

  it("copies the key, so the map does not share it", () => {
    const island = key("map", "spann-island");
    expect(fillNewMap("map-1", island).definition).not.toBe(island);
  });
});

describe("fillNewTerrain", () => {
  it("gives the terrain of the square, on its map", () => {
    expect(fillNewTerrain("map-1", "terrain-1", key("terrain", "plain"), { x: 3, y: 4 })).toEqual({
      identifier: { id: "terrain-1", mapId: "map-1" },
      definition: key("terrain", "plain"),
      position: { x: 3, y: 4 },
    });
  });

  it("copies the key and the position, so the terrain does not share them", () => {
    const plain = key("terrain", "plain");
    const position = { x: 3, y: 4 };
    const terrain = fillNewTerrain("map-1", "terrain-1", plain, position);
    expect(terrain.definition).not.toBe(plain);
    expect(terrain.position).not.toBe(position);
  });
});

describe("fillNewGame", () => {
  it("gives the game on its map, at the first turn of the first player", () => {
    expect(fillNewGame("game-1", key("game", "2-player"), "map-1")).toEqual({
      identifier: { id: "game-1" },
      definition: key("game", "2-player"),
      turn: 0,
      playerTurn: 0,
      mapId: "map-1",
    });
  });

  it("copies the key, so the game does not share it", () => {
    const twoPlayer = key("game", "2-player");
    expect(fillNewGame("game-1", twoPlayer, "map-1").definition).not.toBe(twoPlayer);
  });
});

describe("fillNewPlayer", () => {
  it("gives the player of the game, at its turn, with no funds", () => {
    expect(fillNewPlayer("g1", "player-2", key("player", "blue-moon"), 1)).toEqual({
      identifier: { id: "player-2", gameId: "g1" },
      definition: key("player", "blue-moon"),
      order: 1,
      funds: 0,
    });
  });

  it("copies the key, so the player does not share it", () => {
    const blueMoon = key("player", "blue-moon");
    expect(fillNewPlayer("g1", "player-2", blueMoon, 1).definition).not.toBe(blueMoon);
  });
});

describe("fillNewOutpost", () => {
  it("gives the outpost of the player, in its game, at full health", () => {
    expect(fillNewOutpost("g1", "p1", "outpost-1", key("outpost", "factory"), { x: 1, y: 5 })).toEqual({
      identifier: { id: "outpost-1", gameId: "g1" },
      definition: key("outpost", "factory"),
      position: { x: 1, y: 5 },
      health: 20,
      playerId: "p1",
    });
  });

  it("gives an outpost nobody holds no player", () => {
    expect(fillNewOutpost("g1", undefined, "outpost-1", key("outpost", "city"), { x: 1, y: 5 })).toHaveProperty("playerId", undefined);
  });

  it("copies the key and the position, so the outpost does not share them", () => {
    const factory = key("outpost", "factory");
    const position = { x: 1, y: 5 };
    const outpost = fillNewOutpost("g1", "p1", "outpost-1", factory, position);
    expect(outpost.definition).not.toBe(factory);
    expect(outpost.position).not.toBe(position);
  });
});

describe("generateId", () => {
  it("is the first id of the scope when there are no ids", () => {
    expect(generateId(Scope.Unit, [])).toBe("unit-1");
  });

  it("is one past the highest id of the scope, whatever order the ids are in and whatever gaps they leave", () => {
    expect(generateId(Scope.Unit, ["unit-2", "unit-9", "unit-4"])).toBe("unit-10");
  });

  it.each([
    ["ids of another scope", ["offense-7"]],
    ["ids that only start like the scope's", ["unit-3a", "units-5", "unit-"]],
    ["ids that do not follow the pattern at all", ["tank", "7", ""]],
  ])("leaves out %s", (_name, ids) => {
    expect(generateId(Scope.Unit, ids)).toBe("unit-1");
  });
});

describe("generateUnitId", () => {
  it("is one past the highest unit id", () => {
    expect(generateUnitId(["unit-1", "unit-4", "offense-9"])).toBe("unit-5");
  });
});

describe("generateMovementId", () => {
  it("is one past the highest movement id", () => {
    expect(generateMovementId(["movement-1", "unit-9"])).toBe("movement-2");
  });
});

describe("generateOffenseId", () => {
  it("is one past the highest offense id", () => {
    expect(generateOffenseId(["offense-1", "offense-2", "unit-9"])).toBe("offense-3");
  });
});

describe("generateTransportId", () => {
  it("is one past the highest transport id", () => {
    expect(generateTransportId(["transport-1", "unit-9"])).toBe("transport-2");
  });
});

describe("generateMapId", () => {
  it("is one past the highest map id", () => {
    expect(generateMapId(["map-1", "game-9"])).toBe("map-2");
  });
});

describe("generateTerrainId", () => {
  it("is one past the highest terrain id", () => {
    expect(generateTerrainId(["terrain-1", "terrain-2", "outpost-9"])).toBe("terrain-3");
  });
});

describe("generateGameId", () => {
  it("is one past the highest game id", () => {
    expect(generateGameId(["game-1", "map-9"])).toBe("game-2");
  });
});

describe("generatePlayerId", () => {
  it("is one past the highest player id", () => {
    expect(generatePlayerId(["player-1", "player-2", "unit-9"])).toBe("player-3");
  });
});

describe("generateOutpostId", () => {
  it("is one past the highest outpost id", () => {
    expect(generateOutpostId(["outpost-1", "terrain-9"])).toBe("outpost-2");
  });
});
