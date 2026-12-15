import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  Id,
  ObjectService,
} from "@tac-tics/api";
import type {
  AttackDefinition,
  AttackObject,
  DeployDefinition,
  GameObject,
  MoveObject,
  OutpostDefinition,
  OutpostObject,
  PlayerObject,
  RepairAllActionInput,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { REPAIR_ALL_ACTION, RepairAllActionHandlerImpl } from "../repair-all";

const unitDefinition = (name: string, move: string, fundsCost: number, fuelMax: number, supply: string | undefined = undefined): UnitDefinition => ({
  definition: { scope: "unit", name },
  fundsCost,
  fuelMax,
  fuelDaily: 0,
  moveMax: 3,
  move: { scope: "move", name: move },
  ignoreDefense: false,
  attacks: [],
  capture: undefined,
  transport: undefined,
  supply: supply === undefined ? undefined : { scope: "supply", name: supply },
  stealth: undefined,
});

const attackDefinition = (name: string, ammoMax: number): AttackDefinition => ({
  definition: { scope: "attack", name },
  ammoMax,
  rangeMin: 1,
  rangeMax: 1,
  damage: [],
});

const deployDefinition = (name: string, units: string[]): DeployDefinition => ({
  definition: { scope: "deploy", name },
  allowed: units.map((unit) => ({ unit: { scope: "unit", name: unit } })),
});

const outpostDefinition = (name: string, repair: string | undefined): OutpostDefinition => ({
  definition: { scope: "outpost", name },
  defense: 3,
  headquarters: false,
  deploy: undefined,
  repair: repair === undefined ? undefined : { scope: "deploy", name: repair },
});

const definitions: Definition[] = [
  unitDefinition("infantry", "foot", 1000, 99),
  unitDefinition("apc", "tread", 5000, 70, "apc"),
  unitDefinition("tank", "tread", 7000, 60),
  unitDefinition("recon", "tire", 4000, 80),
  unitDefinition("fighter", "air", 20000, 99),
  unitDefinition("cruiser", "sea", 18000, 99),
  unitDefinition("lander", "transport", 12000, 99),
  attackDefinition("rifle", 9),
  deployDefinition("factory", ["infantry", "apc", "tank", "recon"]),
  deployDefinition("airport", ["fighter"]),
  deployDefinition("port", ["cruiser", "lander"]),
  outpostDefinition("factory", "factory"),
  outpostDefinition("city", "factory"),
  outpostDefinition("headquarters", "factory"),
  outpostDefinition("airport", "airport"),
  outpostDefinition("port", "port"),
  outpostDefinition("lab", undefined),
  outpostDefinition("tower", "tower"),
];

const storeKey = ({ id, gameId, unitId }: UnitReferenceId) => `${gameId}:${unitId}:${id}`;

/**
 * A repair-all handler on a definition service that knows `definitions`, and an object service that holds `players`, `units`, `outposts`, `moves` and
 * `attacks`, and no deploys. It remembers every save, in order.
 */
function createWorld(players: PlayerObject[], units: UnitObject[] = [], outposts: OutpostObject[] = [], moves: MoveObject[] = [], attacks: AttackObject[] = []) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };

  const loaded = new Map<string, BaseObject<UnitReferenceId>>([...moves, ...attacks].map((object) => [`${object.definition.scope}:${storeKey(object.identifier)}`, object]));
  const saves: string[] = [];
  const savedUnits: UnitObject[] = [];
  const savedPlayers: PlayerObject[] = [];
  const savedMoves: MoveObject[] = [];
  const savedAttacks: AttackObject[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "unit" ? units : scope === "outpost" ? outposts : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "move" && scope !== "attack") {
        return unexpected(`load in the scope "${scope}"`);
      }
      const object = loaded.get(`${scope}:${storeKey(identifier as UnitReferenceId)}`);
      return object && (structuredClone(object) as unknown as O);
    },
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      if (scope === "unit") {
        savedUnits.push(object as unknown as UnitObject);
      } else if (scope === "player") {
        savedPlayers.push(object as unknown as PlayerObject);
      } else if (scope === "move") {
        savedMoves.push(object as unknown as MoveObject);
      } else if (scope === "attack") {
        savedAttacks.push(object as unknown as AttackObject);
      } else {
        unexpected(`save in the scope "${scope}"`);
      }
      return object.identifier;
    },
  };

  return { handler: new RepairAllActionHandlerImpl(objectService, definitionService), saves, savedUnits, savedPlayers, savedMoves, savedAttacks };
}

const game = (turn: number, playerTurn: number, id = "g1"): GameObject => ({
  identifier: { id },
  definition: { scope: "game", name: "2-player" },
  turn,
  playerTurn,
  mapId: "m1",
  winId: undefined,
});

const player = (id: string, order: number, gameId = "g1", funds = 0): PlayerObject => ({
  identifier: { id, gameId },
  definition: { scope: "player", name: "orange-star" },
  order,
  funds,
  defeated: false,
});

const unit = (id: string, playerId: string, gameId = "g1"): UnitObject => ({
  identifier: { id, gameId },
  definition: { scope: "unit", name: "infantry" },
  position: { x: 0, y: 0 },
  moved: false,
  acted: false,
  health: 100,
  playerId,
  moveId: "move-1",
  attackIds: [],
  transportId: undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId: undefined,
});

/**
 * The outpost of the kind `definition` at (`x`, 0) of the game `gameId`, held by `playerId`, or by nobody when it is undefined, with the deploy
 * "deploy-1" unless it is a city or a headquarters, which deploy no units.
 */
const outpost = (x: number, playerId: string | undefined, gameId = "g1", definition = "factory"): OutpostObject => ({
  identifier: { id: `outpost-${x}`, gameId },
  definition: { scope: "outpost", name: definition },
  position: { x, y: 0 },
  playerId,
  deployId: definition === "city" || definition === "headquarters" ? undefined : "deploy-1",
});

/** A unit of the kind `definition` and of `playerId` at (`x`, 0) with `health`. */
const woundedAt = (x: number, health: number, playerId = "p2", definition = "infantry"): UnitObject => ({
  ...unit(`unit-${x}`, playerId),
  definition: { scope: "unit", name: definition },
  position: { x, y: 0 },
  health,
});

const twoPlayers = [player("p1", 0), player("p2", 1)];

/** Two players, the second of whom has `funds` to pay for repairs with. */
const fundedPlayers = (funds = 10000) => [player("p1", 0), player("p2", 1, "g1", funds)];

/** The repair of all units of the player of the order `playerTurn`, the second of two players unless it says otherwise. */
const repairAll = (playerTurn = 1): RepairAllActionInput => ({ name: REPAIR_ALL_ACTION, game: game(0, playerTurn) });

describe("RepairAllActionHandlerImpl", () => {
  it("repairs the units of the player whose order the game has the turn of", () => {
    const players = [player("p1", 0, "g1", 10000), player("p2", 1, "g1", 10000)];
    const { handler, savedUnits, savedPlayers } = createWorld(players, [woundedAt(0, 50, "p1"), woundedAt(1, 50, "p2")], [outpost(0, "p1"), outpost(1, "p2")]);

    executePlan(handler, handler.plan(repairAll(0))!);

    expect(savedUnits.map(({ identifier }) => identifier.id)).toEqual(["unit-0"]);
    expect(savedPlayers).toEqual([player("p1", 0, "g1", 9800)]);
  });

  it("gives the player whose turn it is, with nothing to repair or supply when they have no units", () => {
    const { handler, saves } = createWorld(twoPlayers);

    const result = executePlan(handler, handler.plan(repairAll())!);

    expect(result).toEqual({ name: REPAIR_ALL_ACTION, player: player("p2", 1), units: [], moves: [], attacks: [] });
    expect(saves).toEqual(["player"]);
  });

  it("refuses a game in which no player has the order of the turn, and saves nothing", () => {
    const { handler, saves } = createWorld(twoPlayers);

    expect(handler.plan(repairAll(2))).toBeUndefined();
    expect(saves).toEqual([]);
  });

  it("refuses a defeated player who has the turn", () => {
    const { handler } = createWorld([player("p1", 0), { ...player("p2", 1), defeated: true }]);
    expect(handler.plan(repairAll())).toBeUndefined();
  });

  it("only looks at the players of the game", () => {
    const { handler } = createWorld([player("p1", 0), player("elsewhere", 1, "g2")]);
    expect(handler.plan(repairAll())).toBeUndefined();
  });

  it("changes nothing it was given", () => {
    const units = [woundedAt(0, 50)];
    const { handler } = createWorld(fundedPlayers(), units, [outpost(0, "p2")]);
    const actionInput = repairAll();
    const before = JSON.stringify([actionInput, units]);

    executePlan(handler, handler.plan(actionInput)!);

    expect(JSON.stringify([actionInput, units])).toBe(before);
  });

  describe("repairs", () => {
    const healthOf = (units: UnitObject[]) => units.map(({ health }) => health);
    const fundsOf = (players: PlayerObject[]) => players.map(({ funds }) => funds);

    it("repairs each unit of the player on an outpost its player holds that deploys its kind by 20 health, for a fifth of the unit's cost", () => {
      const { handler, savedUnits, savedPlayers } = createWorld(fundedPlayers(), [woundedAt(0, 50), woundedAt(1, 50)], [outpost(0, "p2")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(healthOf(savedUnits)).toEqual([70]);
      expect(fundsOf(savedPlayers)).toEqual([9800]);
    });

    it.each([
      [50, 70, 200],
      [80, 100, 200],
      [81, 100, 200],
      [88, 100, 200],
      [89, 100, 200],
      [90, 100, 100],
      [95, 100, 100],
      [99, 100, 100],
      [100, 100, 0],
    ])("repairs a unit of %i health to %i, never past full health, for a tenth of its cost for each 10 health or part of it (%i)", (health, repaired, cost) => {
      const { handler, savedUnits, savedPlayers } = createWorld(fundedPlayers(), [woundedAt(0, health)], [outpost(0, "p2")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(healthOf(savedUnits)).toEqual([repaired]);
      expect(fundsOf(savedPlayers)).toEqual([10000 - cost]);
    });

    it("charges a tenth of the cost of the unit's own definition for each 10 health", () => {
      const { handler, savedPlayers } = createWorld(fundedPlayers(), [woundedAt(0, 50, "p2", "tank")], [outpost(0, "p2", "g1", "factory")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(fundsOf(savedPlayers)).toEqual([10000 - 1400]);
    });

    it.each([[150, 60, 50], [100, 60, 0], [99, 50, 99], [0, 50, 0]])("repairs only what a player with %i funds can pay for: to %i health, leaving %i", (funds, repaired, left) => {
      const { handler, savedUnits, savedPlayers } = createWorld(fundedPlayers(funds), [woundedAt(0, 50)], [outpost(0, "p2")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(healthOf(savedUnits)).toEqual([repaired]);
      expect(fundsOf(savedPlayers)).toEqual([left]);
    });

    it("pays for the repairs in the order the units are held, until the funds run out", () => {
      const units = [woundedAt(0, 50), woundedAt(1, 50), woundedAt(2, 50)];
      const { handler, savedUnits, savedPlayers } = createWorld(fundedPlayers(300), units, [outpost(0, "p2"), outpost(1, "p2"), outpost(2, "p2")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(healthOf(savedUnits)).toEqual([70, 60, 50]);
      expect(fundsOf(savedPlayers)).toEqual([0]);
    });

    it.each([
      ["infantry", "factory", true],
      ["recon", "factory", true],
      ["tank", "factory", true],
      ["fighter", "airport", true],
      ["cruiser", "port", true],
      ["lander", "port", true],
      ["infantry", "city", true],
      ["infantry", "headquarters", true],
      ["recon", "city", true],
      ["tank", "headquarters", true],
      ["infantry", "airport", false],
      ["infantry", "port", false],
      ["tank", "port", false],
      ["fighter", "city", false],
      ["fighter", "factory", false],
      ["cruiser", "headquarters", false],
      ["lander", "airport", false],
    ])("repairs a unit of the kind %s on a %s: %s", (definition, kind, repaired) => {
      const { handler, savedUnits } = createWorld(fundedPlayers(100000), [woundedAt(0, 50, "p2", definition)], [outpost(0, "p2", "g1", kind)]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(healthOf(savedUnits)).toEqual(repaired ? [70] : []);
    });

    it.each([
      ["whose definition is not known", "silo"],
      ["whose definition names no repair", "lab"],
      ["whose repair is not known", "tower"],
    ])("does not repair a unit on an outpost %s, nor charge for it", (_why, kind) => {
      const { handler, savedUnits, savedPlayers } = createWorld(fundedPlayers(), [woundedAt(0, 50)], [outpost(0, "p2", "g1", kind)]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(savedUnits).toEqual([]);
      expect(fundsOf(savedPlayers)).toEqual([10000]);
    });

    it("does not repair a unit whose definition is not known, nor charge for it", () => {
      const { handler, savedUnits, savedPlayers } = createWorld(fundedPlayers(), [woundedAt(0, 50, "p2", "ghost")], [outpost(0, "p2")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(savedUnits).toEqual([]);
      expect(fundsOf(savedPlayers)).toEqual([10000]);
    });

    it.each([["another player", "p1"], ["nobody", undefined]])("does not repair a unit on an outpost %s holds", (_who, playerId) => {
      const { handler, savedUnits } = createWorld(fundedPlayers(), [woundedAt(0, 50)], [outpost(0, playerId)]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(savedUnits).toEqual([]);
    });

    it("does not repair the units of another player, even on the outposts they hold, nor charge that player", () => {
      const players = [player("p1", 0, "g1", 10000), player("p2", 1)];
      const { handler, savedUnits, savedPlayers } = createWorld(players, [woundedAt(0, 50, "p1")], [outpost(0, "p1")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(savedUnits).toEqual([]);
      expect(savedPlayers).toEqual([player("p2", 1)]);
    });

    it("only looks at the outposts of the game", () => {
      const { handler, savedUnits } = createWorld(fundedPlayers(), [woundedAt(0, 50)], [outpost(0, "p2", "g2")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(savedUnits).toEqual([]);
    });

    it("plans the units to repair, with the cost of repairing each by 10 health", () => {
      const { handler } = createWorld(fundedPlayers(), [woundedAt(0, 50), woundedAt(1, 50, "p2", "tank"), woundedAt(2, 50)], [outpost(0, "p2"), outpost(1, "p2")]);
      expect(handler.plan(repairAll())).toMatchObject({ repairs: [woundedAt(0, 50), woundedAt(1, 50, "p2", "tank")], costs: [100, 700] });
    });

    it("previews the repair and its cost, and saves nothing", () => {
      const { handler, saves } = createWorld(fundedPlayers(), [woundedAt(0, 50)], [outpost(0, "p2")]);
      const result = handler.preview(handler.plan(repairAll())!);
      expect(healthOf(result.units)).toEqual([70]);
      expect(result.player.funds).toBe(9800);
      expect(saves).toEqual([]);
    });
  });

  describe("supplies", () => {
    /** The outpost of the kind `definition` at (`x`, `y`) of the game, held by `playerId`, a factory unless it says otherwise, which repairs the ground units. */
    const outpostAt = (x: number, y: number, playerId: string, definition = "factory"): OutpostObject => ({
      identifier: { id: `outpost-${x}-${y}`, gameId: "g1" },
      definition: { scope: "outpost", name: definition },
      position: { x, y },
      playerId,
      deployId: definition === "factory" ? "deploy-1" : undefined,
    });

    /** A unit of the kind `definition` and of `playerId` at (`x`, `y`), with 50 health, armed with the attack "attack-1", and with the supply "supply-1" if it is an APC. */
    const armedAt = (id: string, x: number, y: number, playerId = "p2", definition = "infantry"): UnitObject => ({
      ...unit(id, playerId),
      definition: { scope: "unit", name: definition },
      position: { x, y },
      health: 50,
      attackIds: ["attack-1"],
      supplyId: definition === "apc" ? "supply-1" : undefined,
      stealthId: undefined,
    });

    /** The move of the unit `unitId`, with `fuel` left. */
    const moveOf = (unitId: string, fuel = 10): MoveObject => ({ identifier: { id: "move-1", gameId: "g1", unitId }, definition: { scope: "move", name: "foot" }, fuel });

    /** The attack "attack-1" of the unit `unitId`, a rifle with `ammo` left. */
    const attackOf = (unitId: string, ammo = 2): AttackObject => ({ identifier: { id: "attack-1", gameId: "g1", unitId }, definition: { scope: "attack", name: "rifle" }, ammo });

    /** A world of `units`, each with a move of 10 fuel and a rifle of 2 ammo, and `outposts`, whose player can pay for repairs. */
    const supplyWorld = (units: UnitObject[], outposts: OutpostObject[] = []) =>
      createWorld(fundedPlayers(), units, outposts, units.map(({ identifier }) => moveOf(identifier.id)), units.map(({ identifier }) => attackOf(identifier.id)));

    const suppliedOf = ({ savedMoves, savedAttacks }: ReturnType<typeof createWorld>) => ({
      moves: savedMoves.map(({ identifier, fuel }) => [identifier.unitId, fuel]),
      attacks: savedAttacks.map(({ identifier, ammo }) => [identifier.unitId, ammo]),
    });

    it("refuels and rearms each unit of the player on an outpost its player holds, up to the full fuel and ammo of its definitions, and repairs it", () => {
      const world = supplyWorld([armedAt("u1", 0, 0)], [outpostAt(0, 0, "p2")]);

      executePlan(world.handler, world.handler.plan(repairAll())!);

      expect(suppliedOf(world)).toEqual({ moves: [["u1", 99]], attacks: [["u1", 9]] });
      expect(world.savedMoves).toEqual([moveOf("u1", 99)]);
      expect(world.savedAttacks).toEqual([attackOf("u1", 9)]);
      expect(world.savedUnits.map(({ health }) => health)).toEqual([70]);
    });

    it("does not supply the units next to an APC: the supply of all units that follows the repair of all units does", () => {
      const world = supplyWorld([armedAt("u1", 0, 0), armedAt("apc", 1, 0, "p2", "apc")]);

      const result = executePlan(world.handler, world.handler.plan(repairAll())!);

      expect(result).toEqual({ name: REPAIR_ALL_ACTION, player: player("p2", 1, "g1", 10000), units: [], moves: [], attacks: [] });
      expect(world.saves).toEqual(["player"]);
    });

    it("does not supply a unit on an outpost another player holds, nor the units of another player on the outposts they hold", () => {
      const world = supplyWorld([armedAt("u1", 5, 5), armedAt("u2", 6, 6, "p1")], [outpostAt(5, 5, "p1"), outpostAt(6, 6, "p1")]);
      executePlan(world.handler, world.handler.plan(repairAll())!);
      expect(suppliedOf(world)).toEqual({ moves: [], attacks: [] });
    });

    it("rearms every attack of the unit, each up to its own definition", () => {
      const rifles = { ...armedAt("u1", 0, 0), attackIds: ["attack-1", "attack-2"] };
      const second = { ...attackOf("u1", 0), identifier: { id: "attack-2", gameId: "g1", unitId: "u1" } };
      const world = createWorld(fundedPlayers(), [rifles], [outpostAt(0, 0, "p2")], [moveOf("u1")], [attackOf("u1"), second]);

      executePlan(world.handler, world.handler.plan(repairAll())!);

      expect(world.savedAttacks.map(({ identifier, ammo }) => [identifier.id, ammo])).toEqual([["attack-1", 9], ["attack-2", 9]]);
    });

    it("skips the move or the attack of a unit that is not held, and supplies the rest", () => {
      const world = createWorld(fundedPlayers(), [armedAt("u1", 0, 0), armedAt("u2", 1, 0)], [outpostAt(0, 0, "p2"), outpostAt(1, 0, "p2")], [moveOf("u2")], [attackOf("u1")]);

      executePlan(world.handler, world.handler.plan(repairAll())!);

      expect(suppliedOf(world)).toEqual({ moves: [["u2", 99]], attacks: [["u1", 9]] });
    });


    it("saves the player, then the units, then the moves, then the attacks", () => {
      const { handler, saves } = supplyWorld([armedAt("u1", 0, 0)], [outpostAt(0, 0, "p2")]);
      executePlan(handler, handler.plan(repairAll())!);
      expect(saves).toEqual(["player", "unit", "move", "attack"]);
    });

    it("supplies a unit on an outpost its player holds even when the player cannot pay for its repair", () => {
      const world = createWorld(twoPlayers, [armedAt("u1", 0, 0)], [outpostAt(0, 0, "p2")], [moveOf("u1")], [attackOf("u1")]);
      executePlan(world.handler, world.handler.plan(repairAll())!);
      expect(suppliedOf(world)).toEqual({ moves: [["u1", 99]], attacks: [["u1", 9]] });
      expect(world.savedUnits.map(({ health }) => health)).toEqual([50]);
    });

    it.each(["city", "headquarters"])("refuels and rearms a ground unit on a %s its player holds, as a factory does, though it deploys none", (kind) => {
      const world = supplyWorld([armedAt("u1", 0, 0)], [outpostAt(0, 0, "p2", kind)]);
      executePlan(world.handler, world.handler.plan(repairAll())!);
      expect(suppliedOf(world)).toEqual({ moves: [["u1", 99]], attacks: [["u1", 9]] });
    });

    it("does not supply a unit on an outpost whose repair does not allow its kind", () => {
      const fighter = armedAt("u1", 0, 0, "p2", "fighter");
      const world = createWorld(fundedPlayers(), [fighter], [outpostAt(0, 0, "p2")], [moveOf("u1")], [attackOf("u1")]);
      executePlan(world.handler, world.handler.plan(repairAll())!);
      expect(suppliedOf(world)).toEqual({ moves: [], attacks: [] });
    });

    it("plans the full fuel and ammo of each move and attack an outpost supplies", () => {
      const { handler } = supplyWorld([armedAt("u1", 0, 0)], [outpostAt(0, 0, "p2")]);
      expect(handler.plan(repairAll())).toMatchObject({ moves: [moveOf("u1")], fuels: [99], attacks: [attackOf("u1")], ammos: [9] });
    });

    it("previews the supply, and saves nothing", () => {
      const { handler, saves } = supplyWorld([armedAt("u1", 0, 0)], [outpostAt(0, 0, "p2")]);
      expect(handler.preview(handler.plan(repairAll())!)).toMatchObject({ moves: [moveOf("u1", 99)], attacks: [attackOf("u1", 9)] });
      expect(saves).toEqual([]);
    });
  });
});
