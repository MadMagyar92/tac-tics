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
  GameObject,
  MoveObject,
  PlayerObject,
  SupplyAllActionInput,
  SupplyDefinition,
  SupplyObject,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { SUPPLY_ALL_ACTION, SupplyAllActionHandlerImpl } from "../supply-all";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const unitDefinition = (name: string, fuelMax: number): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 1000,
  fuelMax,
  fuelDaily: 0,
  moveMax: 3,
  move: key("move", "foot"),
  ignoreDefense: false,
  attacks: [],
  capture: undefined,
  transport: undefined,
  supply: name === "apc" ? key("supply", "apc") : undefined,
  stealth: undefined,
});

const definitions: Definition[] = [
  unitDefinition("infantry", 99),
  unitDefinition("apc", 70),
  { definition: key("attack", "rifle"), ammoMax: 9, rangeMin: 1, rangeMax: 1, damage: [] } as AttackDefinition,
  { definition: key("supply", "apc"), allowed: [{ unit: key("unit", "infantry") }, { unit: key("unit", "apc") }] } as SupplyDefinition,
];

const storeKey = ({ id, gameId, unitId }: UnitReferenceId) => `${gameId}:${unitId}:${id}`;

const game = (playerTurn = 1, id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn, mapId: "m1", winId: undefined });

const player = (id: string, order: number, gameId = "g1"): PlayerObject => ({ identifier: { id, gameId }, definition: key("player", "orange-star"), order, funds: 0, defeated: false });

const twoPlayers = [player("p1", 0), player("p2", 1)];

/** A ready unit of the kind `definition` and of `playerId` at (`x`, `y`), armed with the attack "attack-1", with the supply "supply-1" if it is an APC. */
const unitAt = (id: string, x: number, y: number, playerId = "p2", definition = "infantry", gameId = "g1"): UnitObject => ({
  identifier: { id, gameId },
  definition: key("unit", definition),
  position: { x, y },
  moved: false,
  acted: false,
  health: 50,
  playerId,
  moveId: "move-1",
  attackIds: ["attack-1"],
  transportId: undefined,
  captureId: undefined,
  supplyId: definition === "apc" ? "supply-1" : undefined,
  stealthId: undefined,
});

/** The APC `id` of `playerId` at (`x`, `y`). */
const apcAt = (id: string, x: number, y: number, playerId = "p2") => unitAt(id, x, y, playerId, "apc");

/** The move "move-1" of the unit `unitId`, with `fuel` left. */
const moveOf = (unitId: string, fuel = 10): MoveObject => ({ identifier: { id: "move-1", gameId: "g1", unitId }, definition: key("move", "foot"), fuel });

/** The attack "attack-1" of the unit `unitId`, a rifle with `ammo` left. */
const attackOf = (unitId: string, ammo = 2): AttackObject => ({ identifier: { id: "attack-1", gameId: "g1", unitId }, definition: key("attack", "rifle"), ammo });

type World = { players?: PlayerObject[]; units?: UnitObject[]; transports?: TransportObject[] };

/**
 * A supply-all handler, on a real supply handler, on a definition service that knows `definitions`, and an object service that holds `players`,
 * `units` and `transports`, the supply "supply-1" of each APC, and a move of 10 fuel and a rifle of 2 ammo for every unit. It remembers every save, in order.
 */
function createWorld({ players = twoPlayers, units = [], transports = [] }: World = {}) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };

  const supplies = units.flatMap(({ identifier, supplyId }): SupplyObject[] => (supplyId ? [{ identifier: { id: supplyId, gameId: identifier.gameId, unitId: identifier.id }, definition: key("supply", "apc") }] : []));
  const moves = units.map(({ identifier }) => moveOf(identifier.id));
  const attacks = units.map(({ identifier }) => attackOf(identifier.id));
  const loaded = new Map<string, BaseObject<UnitReferenceId>>([...supplies, ...moves, ...attacks].map((object) => [`${object.definition.scope}:${storeKey(object.identifier)}`, object]));
  const saves: string[] = [];
  const savedMoves: MoveObject[] = [];
  const savedAttacks: AttackObject[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "unit" ? units : scope === "transport" ? transports : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      const object = loaded.get(`${scope}:${storeKey(identifier as UnitReferenceId)}`);
      return object && (structuredClone(object) as unknown as O);
    },
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      if (scope === "move") {
        savedMoves.push(object as unknown as MoveObject);
      } else if (scope === "attack") {
        savedAttacks.push(object as unknown as AttackObject);
      } else {
        unexpected(`save in the scope "${scope}"`);
      }
      return object.identifier;
    },
  };

  return { handler: new SupplyAllActionHandlerImpl(objectService, definitionService), saves, savedMoves, savedAttacks };
}

/** The supply of all units of the game, on the turn of the player of the order `playerTurn`, the second of two players unless it says otherwise. */
const supplyAll = (playerTurn = 1): SupplyAllActionInput => ({ name: SUPPLY_ALL_ACTION, game: game(playerTurn) });

const suppliedOf = ({ savedMoves, savedAttacks }: ReturnType<typeof createWorld>) => ({
  moves: savedMoves.map(({ identifier, fuel }) => [identifier.unitId, fuel]),
  attacks: savedAttacks.map(({ identifier, ammo }) => [identifier.unitId, ammo]),
});

describe("SUPPLY_ALL_ACTION", () => {
  it("is the action named supply-all", () => {
    expect(SUPPLY_ALL_ACTION).toBe("supply-all");
  });
});

describe("SupplyAllActionHandlerImpl", () => {
  it("supplies the units beside every unit of the player whose turn it is that can supply, up to the full fuel and ammo of their definitions", () => {
    const world = createWorld({ units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0), apcAt("apc-2", 5, 5), unitAt("u2", 5, 6), unitAt("u3", 9, 9)] });

    const result = executePlan(world.handler, world.handler.plan(supplyAll())!);

    expect(result).toEqual({ name: SUPPLY_ALL_ACTION, moves: [moveOf("u1", 99), moveOf("u2", 99)], attacks: [attackOf("u1", 9), attackOf("u2", 9)] });
    expect(suppliedOf(world)).toEqual({ moves: [["u1", 99], ["u2", 99]], attacks: [["u1", 9], ["u2", 9]] });
  });

  it("leaves the units that supply as they were, and saves no unit: supplying is not their action", () => {
    const world = createWorld({ units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0)] });
    executePlan(world.handler, world.handler.plan(supplyAll())!);
    expect(world.saves).toEqual(["move", "attack"]);
  });

  it("supplies a unit beside two units that supply it once", () => {
    const world = createWorld({ units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0), apcAt("apc-2", 2, 0)] });
    executePlan(world.handler, world.handler.plan(supplyAll())!);
    expect(suppliedOf(world)).toEqual({ moves: [["u1", 99]], attacks: [["u1", 9]] });
  });

  it("has two APCs beside each other supply each other", () => {
    const world = createWorld({ units: [apcAt("apc-1", 0, 0), apcAt("apc-2", 1, 0)] });
    executePlan(world.handler, world.handler.plan(supplyAll())!);
    expect(suppliedOf(world).moves).toEqual([["apc-2", 70], ["apc-1", 70]]);
  });

  it("only supplies with the units of the player whose turn it is", () => {
    const world = createWorld({ units: [apcAt("apc-1", 0, 0, "p1"), unitAt("u1", 1, 0, "p1"), apcAt("apc-2", 5, 5), unitAt("u2", 5, 6)] });

    executePlan(world.handler, world.handler.plan(supplyAll())!);

    expect(suppliedOf(world).moves).toEqual([["u2", 99]]);
  });

  it("goes by the order of the turn, not the order the players are held in", () => {
    const world = createWorld({ units: [apcAt("apc-1", 0, 0, "p1"), unitAt("u1", 1, 0, "p1"), apcAt("apc-2", 5, 5), unitAt("u2", 5, 6)] });

    executePlan(world.handler, world.handler.plan(supplyAll(0))!);

    expect(suppliedOf(world).moves).toEqual([["u1", 99]]);
  });

  it("plans the supply of each unit that can supply, with the units it supplies, skipping those that cannot", () => {
    const transported: TransportObject = { identifier: { id: "transport-1", gameId: "g1", unitId: "lander" }, definition: key("transport", "lander"), unitIds: ["apc-3"] };
    const { handler } = createWorld({ units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0), apcAt("idle", 9, 9), apcAt("apc-3", 5, 5), unitAt("u2", 5, 6)], transports: [transported] });

    const plan = handler.plan(supplyAll())!;

    expect(plan.supplies.map(({ unit, targets }) => [unit.identifier.id, targets.map(({ identifier }) => identifier.id)])).toEqual([["apc-1", ["u1"]]]);
  });

  it("supplies nothing when no unit can supply, and saves nothing", () => {
    const world = createWorld({ units: [unitAt("u1", 0, 0), unitAt("u2", 1, 0)] });

    const result = executePlan(world.handler, world.handler.plan(supplyAll())!);

    expect(result).toEqual({ name: SUPPLY_ALL_ACTION, moves: [], attacks: [] });
    expect(world.saves).toEqual([]);
  });

  it("refuses a game in which no player has the order of the turn", () => {
    const { handler } = createWorld({ units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0)] });
    expect(handler.plan(supplyAll(2))).toBeUndefined();
  });

  it("refuses a defeated player who has the turn", () => {
    const { handler } = createWorld({ players: [player("p1", 0), { ...player("p2", 1), defeated: true }], units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0)] });
    expect(handler.plan(supplyAll())).toBeUndefined();
  });

  it("only looks at the players of the game", () => {
    const { handler } = createWorld({ players: [player("p1", 0), player("elsewhere", 1, "g2")], units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0)] });
    expect(handler.plan(supplyAll())).toBeUndefined();
  });

  it("saves the moves, then the attacks", () => {
    const world = createWorld({ units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0), unitAt("u2", 0, 1)] });
    executePlan(world.handler, world.handler.plan(supplyAll())!);
    expect(world.saves).toEqual(["move", "move", "attack", "attack"]);
  });

  it("previews the supply, and saves nothing", () => {
    const { handler, saves } = createWorld({ units: [apcAt("apc-1", 0, 0), unitAt("u1", 1, 0)] });
    expect(handler.preview(handler.plan(supplyAll())!)).toEqual({ name: SUPPLY_ALL_ACTION, moves: [moveOf("u1", 99)], attacks: [attackOf("u1", 9)] });
    expect(saves).toEqual([]);
  });
});
