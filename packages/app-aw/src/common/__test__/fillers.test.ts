import type { DefinitionKey } from "@tac-tics/api";
import { AppScope, type AttackDefinition, type UnitDefinition } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import {
  fillNewAttack,
  fillNewCapture,
  fillNewDeploy,
  fillNewGame,
  fillNewMap,
  fillNewMove,
  fillNewOutpost,
  fillNewPlayer,
  fillNewStealth,
  fillNewSupply,
  fillNewTeam,
  fillNewTerrain,
  fillNewTransport,
  fillNewUnit,
  fillNewWin,
  generateAttackId,
  generateCaptureId,
  generateDeployId,
  generateGameId,
  generateId,
  generateMapId,
  generateMoveId,
  generateOutpostId,
  generatePlayerId,
  generateStealthId,
  generateSupplyId,
  generateTeamId,
  generateTerrainId,
  generateTransportId,
  generateUnitId,
  generateWinId,
} from "../fillers";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

describe("fillNewMove", () => {
  it("gives the move of the unit, in its game, with the fuel it starts with", () => {
    expect(fillNewMove("g1", "unit-1", "move-1", key("move", "foot"), 99)).toEqual({
      identifier: { id: "move-1", gameId: "g1", unitId: "unit-1" },
      definition: key("move", "foot"),
      fuel: 99,
    });
  });

  it("copies the key, so the move does not share it", () => {
    const foot = key("move", "foot");
    expect(fillNewMove("g1", "unit-1", "move-1", foot, 99).definition).not.toBe(foot);
  });
});

describe("fillNewAttack", () => {
  it("gives the attack of the unit, in its game, with the ammo it starts with", () => {
    expect(fillNewAttack("g1", "unit-1", "attack-1", key("attack", "rifle"), 9)).toEqual({
      identifier: { id: "attack-1", gameId: "g1", unitId: "unit-1" },
      definition: key("attack", "rifle"),
      ammo: 9,
    });
  });

  it("copies the key, so the attack does not share it", () => {
    const rifle = key("attack", "rifle");
    expect(fillNewAttack("g1", "unit-1", "attack-1", rifle, 9).definition).not.toBe(rifle);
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

describe("fillNewSupply", () => {
  it("gives the supply of the unit, in its game", () => {
    expect(fillNewSupply("g1", "unit-1", "supply-1", key("supply", "apc"))).toEqual({
      identifier: { id: "supply-1", gameId: "g1", unitId: "unit-1" },
      definition: key("supply", "apc"),
    });
  });

  it("copies the key, so the supply does not share it", () => {
    const apc = key("supply", "apc");
    expect(fillNewSupply("g1", "unit-1", "supply-1", apc).definition).not.toBe(apc);
  });
});

const attackDefinition = (name: string, ammoMax: number): AttackDefinition => ({ definition: key("attack", name), ammoMax, rangeMin: 1, rangeMax: 1, damage: [] });

const kind = (name: string, transport?: string, supply?: string): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 1000,
  fuelMax: 70,
  fuelDaily: 0,
  moveMax: 3,
  move: key("move", "tread"),
  ignoreDefense: false,
  attacks: [],
  capture: undefined,
  transport: transport === undefined ? undefined : key("transport", transport),
  supply: supply === undefined ? undefined : key("supply", supply),
  stealth: undefined,
});

describe("fillNewUnit", () => {
  const attacks = [attackDefinition("cannon", 9), attackDefinition("machine-gun", 99)];

  it("gives the unit of the player, with a move of full fuel and an attack of full ammo for each of its attack definitions, in order", () => {
    expect(fillNewUnit("g1", "p1", "unit-1", kind("tank"), attacks, { x: 1, y: 5 })).toEqual({
      unit: {
        identifier: { id: "unit-1", gameId: "g1" },
        definition: key("unit", "tank"),
        position: { x: 1, y: 5 },
        moved: false,
        acted: false,
        health: 100,
        playerId: "p1",
        moveId: "move-1",
        attackIds: ["attack-1", "attack-2"],
        transportId: undefined,
        captureId: undefined,
        supplyId: undefined,
        stealthId: undefined,
      },
      move: fillNewMove("g1", "unit-1", "move-1", key("move", "tread"), 70),
      attacks: [fillNewAttack("g1", "unit-1", "attack-1", key("attack", "cannon"), 9), fillNewAttack("g1", "unit-1", "attack-2", key("attack", "machine-gun"), 99)],
      transport: undefined,
      supply: undefined,
    });
  });

  it("gives a unit that can transport units an empty transport, which the unit holds", () => {
    const { unit, transport } = fillNewUnit("g1", "p1", "unit-1", kind("apc", "apc"), [], { x: 1, y: 5 });
    expect(transport).toEqual(fillNewTransport("g1", "unit-1", "transport-1", key("transport", "apc")));
    expect(unit.transportId).toBe("transport-1");
  });

  it("gives a unit that can supply units a supply, which the unit holds", () => {
    const { unit, supply } = fillNewUnit("g1", "p1", "unit-1", kind("apc", "apc", "apc"), [], { x: 1, y: 5 });
    expect(supply).toEqual(fillNewSupply("g1", "unit-1", "supply-1", key("supply", "apc")));
    expect(unit.supplyId).toBe("supply-1");
  });

  it("gives a unit that cannot supply units no supply", () => {
    const { unit, supply } = fillNewUnit("g1", "p1", "unit-1", kind("apc", "apc"), [], { x: 1, y: 5 });
    expect(supply).toBeUndefined();
    expect(unit.supplyId).toBeUndefined();
  });

  it("gives a unit with no attack definitions no attacks", () => {
    const { unit, attacks: filled } = fillNewUnit("g1", "p1", "unit-1", kind("apc", "apc"), [], { x: 1, y: 5 });
    expect(filled).toEqual([]);
    expect(unit.attackIds).toEqual([]);
  });

  it("copies the keys and the position, so nothing it gives shares them with what it was made from", () => {
    const apc = kind("apc", "apc");
    const position = { x: 1, y: 5 };
    const filled = fillNewUnit("g1", "p1", "unit-1", apc, attacks, position);
    expect(filled.unit.definition).not.toBe(apc.definition);
    expect(filled.unit.position).not.toBe(position);
    expect(filled.move.definition).not.toBe(apc.move);
    expect(filled.attacks[0].definition).not.toBe(attacks[0].definition);
    expect(filled.transport?.definition).not.toBe(apc.transport);
    expect(fillNewUnit("g1", "p1", "unit-1", kind("apc", "apc", "apc"), [], position).supply?.definition).not.toBe(apc.supply);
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
  it("gives the player of the game, at its turn, with no funds, and not defeated", () => {
    expect(fillNewPlayer("g1", "player-2", key("player", "blue-moon"), 1)).toEqual({
      identifier: { id: "player-2", gameId: "g1" },
      definition: key("player", "blue-moon"),
      order: 1,
      funds: 0,
      defeated: false,
    });
  });

  it("copies the key, so the player does not share it", () => {
    const blueMoon = key("player", "blue-moon");
    expect(fillNewPlayer("g1", "player-2", blueMoon, 1).definition).not.toBe(blueMoon);
  });
});

describe("fillNewTeam", () => {
  it("gives the team of the game, with the ids of the players on it", () => {
    expect(fillNewTeam("g1", "team-1", key("team", "2-player"), ["player-1", "player-3"])).toEqual({
      identifier: { id: "team-1", gameId: "g1" },
      definition: key("team", "2-player"),
      playerIds: ["player-1", "player-3"],
    });
  });

  it("copies the key and the ids, so the team shares neither", () => {
    const a = key("team", "2-player");
    const playerIds = ["player-1"];
    const team = fillNewTeam("g1", "team-1", a, playerIds);
    expect(team.definition).not.toBe(a);
    expect(team.playerIds).not.toBe(playerIds);
  });
});

describe("fillNewDeploy", () => {
  it("gives the deploy of the outpost, in its game", () => {
    expect(fillNewDeploy("g1", "outpost-1", "deploy-1", key("deploy", "factory"))).toEqual({
      identifier: { id: "deploy-1", gameId: "g1", outpostId: "outpost-1" },
      definition: key("deploy", "factory"),
    });
  });

  it("copies the key, so the deploy does not share it", () => {
    const factory = key("deploy", "factory");
    expect(fillNewDeploy("g1", "outpost-1", "deploy-1", factory).definition).not.toBe(factory);
  });
});

describe("fillNewOutpost", () => {
  it("gives the outpost of the player, in its game, with its deploy", () => {
    expect(fillNewOutpost("g1", "p1", "outpost-1", key("outpost", "factory"), "deploy-1", { x: 1, y: 5 })).toEqual({
      identifier: { id: "outpost-1", gameId: "g1" },
      definition: key("outpost", "factory"),
      position: { x: 1, y: 5 },
      playerId: "p1",
      deployId: "deploy-1",
    });
  });

  it("gives an outpost nobody holds no player", () => {
    expect(fillNewOutpost("g1", undefined, "outpost-1", key("outpost", "city"), undefined, { x: 1, y: 5 })).toHaveProperty("playerId", undefined);
  });

  it("gives an outpost that deploys no units no deploy", () => {
    expect(fillNewOutpost("g1", "p1", "outpost-1", key("outpost", "city"), undefined, { x: 1, y: 5 })).toHaveProperty("deployId", undefined);
  });

  it("copies the key and the position, so the outpost does not share them", () => {
    const factory = key("outpost", "factory");
    const position = { x: 1, y: 5 };
    const outpost = fillNewOutpost("g1", "p1", "outpost-1", factory, "deploy-1", position);
    expect(outpost.definition).not.toBe(factory);
    expect(outpost.position).not.toBe(position);
  });
});

describe("fillNewCapture", () => {
  it("gives the capture of the unit, in its game, with the 20 health of an outpost nobody has captured from", () => {
    expect(fillNewCapture("g1", "unit-1", "capture-1", key("capture", "infantry"))).toEqual({
      identifier: { id: "capture-1", gameId: "g1", unitId: "unit-1" },
      definition: key("capture", "infantry"),
      health: 20,
    });
  });

  it("copies the key, so the capture does not share it", () => {
    const infantry = key("capture", "infantry");
    const capture = fillNewCapture("g1", "unit-1", "capture-1", infantry);
    expect(capture.definition).toEqual(infantry);
    expect(capture.definition).not.toBe(infantry);
  });
});

describe("generateId", () => {
  it("is the first id of the scope when there are no ids", () => {
    expect(generateId(AppScope.Unit, [])).toBe("unit-1");
  });

  it("is one past the highest id of the scope, whatever order the ids are in and whatever gaps they leave", () => {
    expect(generateId(AppScope.Unit, ["unit-2", "unit-9", "unit-4"])).toBe("unit-10");
  });

  it.each([
    ["ids of another scope", ["attack-7"]],
    ["ids that only start like the scope's", ["unit-3a", "units-5", "unit-"]],
    ["ids that do not follow the pattern at all", ["tank", "7", ""]],
  ])("leaves out %s", (_name, ids) => {
    expect(generateId(AppScope.Unit, ids)).toBe("unit-1");
  });
});

describe("generateUnitId", () => {
  it("is one past the highest unit id", () => {
    expect(generateUnitId(["unit-1", "unit-4", "attack-9"])).toBe("unit-5");
  });
});

describe("generateMoveId", () => {
  it("is one past the highest move id", () => {
    expect(generateMoveId(["move-1", "unit-9"])).toBe("move-2");
  });
});

describe("generateAttackId", () => {
  it("is one past the highest attack id", () => {
    expect(generateAttackId(["attack-1", "attack-2", "unit-9"])).toBe("attack-3");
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

describe("generateDeployId", () => {
  it("is one past the highest deploy id", () => {
    expect(generateDeployId(["deploy-1", "outpost-9"])).toBe("deploy-2");
  });
});

describe("generateCaptureId", () => {
  it("is one past the highest capture id", () => {
    expect(generateCaptureId(["capture-1", "outpost-9"])).toBe("capture-2");
  });
});

describe("generateSupplyId", () => {
  it("is one past the highest supply id", () => {
    expect(generateSupplyId(["supply-1", "transport-9"])).toBe("supply-2");
  });
});

describe("fillNewStealth", () => {
  it("gives the stealth of the unit, which holds nothing but its identifier and a copy of its definition", () => {
    const definition = key("stealth", "sub");
    const stealth = fillNewStealth("g1", "unit-1", "stealth-1", definition);

    expect(stealth).toEqual({ identifier: { id: "stealth-1", gameId: "g1", unitId: "unit-1" }, definition: key("stealth", "sub") });
    expect(stealth.definition).not.toBe(definition);
  });
});

describe("generateStealthId", () => {
  it("gives the next stealth id, one past the highest", () => {
    expect(generateStealthId([])).toBe("stealth-1");
    expect(generateStealthId(["stealth-2", "capture-9"])).toBe("stealth-3");
  });
});

describe("generateTeamId", () => {
  it("gives the next team id, one past the highest", () => {
    expect(generateTeamId([])).toBe("team-1");
    expect(generateTeamId(["team-2", "player-9"])).toBe("team-3");
  });
});

describe("fillNewWin", () => {
  it("gives the win of the game, by the player or the team who wins, on the turn it ends, for the reason given", () => {
    expect(fillNewWin("g1", "win-1", key("win", "units"), { playerId: undefined, teamId: "team-2" }, 12, "lose-units")).toEqual({
      identifier: { id: "win-1", gameId: "g1" },
      definition: key("win", "units"),
      playerId: undefined,
      teamId: "team-2",
      turn: 12,
      reason: "lose-units",
    });
  });

  it("copies the key, so the win does not share it", () => {
    const turns = key("win", "turns");
    expect(fillNewWin("g1", "win-1", turns, { playerId: undefined, teamId: undefined }, 100, "end-game").definition).not.toBe(turns);
  });
});

describe("generateWinId", () => {
  it("gives the next win id, one past the highest", () => {
    expect(generateWinId([])).toBe("win-1");
    expect(generateWinId(["win-1", "team-4"])).toBe("win-2");
  });
});
