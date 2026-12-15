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
  SupplyActionInput,
  SupplyDefinition,
  SupplyObject,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { SUPPLY_ACTION, SupplyActionHandlerImpl } from "../supply";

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
  unitDefinition("fighter", 99),
  { definition: key("attack", "rifle"), ammoMax: 9, rangeMin: 1, rangeMax: 1, damage: [] } as AttackDefinition,
  { definition: key("supply", "apc"), allowed: [{ unit: key("unit", "infantry") }, { unit: key("unit", "apc") }] } as SupplyDefinition,
];

const storeKey = ({ id, gameId, unitId }: UnitReferenceId) => `${gameId}:${unitId}:${id}`;

/** The players of the game: p1, whose turn it is, and p2. */
const players: PlayerObject[] = [
  { identifier: { id: "p1", gameId: "g1" }, definition: key("player", "orange-star"), order: 0, funds: 0, defeated: false },
  { identifier: { id: "p2", gameId: "g1" }, definition: key("player", "blue-moon"), order: 1, funds: 0, defeated: false },
];

type World = { units?: UnitObject[]; transports?: TransportObject[]; supplies?: SupplyObject[]; moves?: MoveObject[]; attacks?: AttackObject[] };

/**
 * A supply handler on a definition service that knows `definitions`, and an object service that holds the `players`, `units`, `transports`, `supplies`, `moves`
 * and `attacks`, by default the supply "supply-1" of the APC "apc", and a move of 10 fuel and a rifle of 2 ammo for every unit. It remembers every save, in order.
 */
function createWorld({ units = [], transports = [], supplies = [supplyOf("apc")], moves = units.map(({ identifier }) => moveOf(identifier.id)), attacks = units.map(({ identifier }) => attackOf(identifier.id)) }: World = {}) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };

  const loaded = new Map<string, BaseObject<UnitReferenceId>>([...supplies, ...moves, ...attacks].map((object) => [`${object.definition.scope}:${storeKey(object.identifier)}`, object]));
  const saves: string[] = [];
  const savedUnits: UnitObject[] = [];
  const savedMoves: MoveObject[] = [];
  const savedAttacks: AttackObject[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "unit" ? units : scope === "transport" ? transports : scope === "player" ? players : unexpected(`loadAllFromGame in the scope "${scope}"`);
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
      if (scope === "unit") {
        savedUnits.push(object as unknown as UnitObject);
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

  return { handler: new SupplyActionHandlerImpl(objectService, definitionService), saves, savedUnits, savedMoves, savedAttacks };
}

const game = (id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1", winId: undefined });

/** A unit of the kind `definition` and of `playerId` at (`x`, `y`), which has moved but not acted, armed with the attack "attack-1", with the supply "supply-1" if it is an APC. */
const unitAt = (id: string, x: number, y: number, playerId = "p1", definition = "infantry", gameId = "g1"): UnitObject => ({
  identifier: { id, gameId },
  definition: key("unit", definition),
  position: { x, y },
  moved: true,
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

/** The APC "apc" of p1 at (5, 5). */
const apc = (gameId = "g1") => unitAt("apc", 5, 5, "p1", "apc", gameId);

/** The supply "supply-1" of the unit `unitId`. */
function supplyOf(unitId: string): SupplyObject {
  return { identifier: { id: "supply-1", gameId: "g1", unitId }, definition: key("supply", "apc") };
}

/** The move "move-1" of the unit `unitId`, with `fuel` left. */
function moveOf(unitId: string, fuel = 10): MoveObject {
  return { identifier: { id: "move-1", gameId: "g1", unitId }, definition: key("move", "foot"), fuel };
}

/** The attack "attack-1" of the unit `unitId`, a rifle with `ammo` left. */
function attackOf(unitId: string, ammo = 2): AttackObject {
  return { identifier: { id: "attack-1", gameId: "g1", unitId }, definition: key("attack", "rifle"), ammo };
}

const supply = (unit: UnitObject): SupplyActionInput => ({ name: SUPPLY_ACTION, game: game(), unit });

const targetsOf = (world: ReturnType<typeof createWorld>, unit = apc()) => world.handler.plan(supply(unit))?.targets.map(({ identifier }) => identifier.id);

describe("SUPPLY_ACTION", () => {
  it("is the action named supply", () => {
    expect(SUPPLY_ACTION).toBe("supply");
  });
});

describe("SupplyActionHandlerImpl", () => {
  describe("plan", () => {
    it("supplies the units of the unit's player beside it, with the full fuel and ammo of their definitions", () => {
      const { handler } = createWorld({ units: [apc(), unitAt("u1", 6, 5), unitAt("u2", 5, 4)] });
      expect(handler.plan(supply(apc()))).toEqual({
        name: SUPPLY_ACTION,
        unit: apc(),
        supply: supplyOf("apc"),
        targets: [unitAt("u1", 6, 5), unitAt("u2", 5, 4)],
        moves: [moveOf("u1"), moveOf("u2")],
        fuels: [99, 99],
        attacks: [attackOf("u1"), attackOf("u2")],
        ammos: [9, 9],
      });
    });

    it.each([[6, 5], [4, 5], [5, 6], [5, 4]])("supplies a unit at (%i, %i), on a side of the unit at (5, 5)", (x, y) => {
      expect(targetsOf(createWorld({ units: [apc(), unitAt("u1", x, y)] }))).toEqual(["u1"]);
    });

    it.each([[6, 6], [4, 4], [7, 5], [5, 3], [5, 5]])("does not supply a unit at (%i, %i), which is not beside the unit at (5, 5)", (x, y) => {
      expect(targetsOf(createWorld({ units: [apc(), unitAt("u1", x, y), unitAt("u2", 6, 5)] }))).toEqual(["u2"]);
    });

    it("supplies an APC beside it, but not itself", () => {
      expect(targetsOf(createWorld({ units: [apc(), unitAt("apc-2", 6, 5, "p1", "apc")] }))).toEqual(["apc-2"]);
    });

    it("only supplies the kinds of units its supply definition allows", () => {
      expect(targetsOf(createWorld({ units: [apc(), unitAt("u1", 6, 5, "p1", "fighter"), unitAt("u2", 4, 5)] }))).toEqual(["u2"]);
    });

    it("only supplies the units of its player, in its game", () => {
      expect(targetsOf(createWorld({ units: [apc(), unitAt("u1", 6, 5, "p2"), unitAt("u2", 4, 5, "p1", "infantry", "g2"), unitAt("u3", 5, 6)] }))).toEqual(["u3"]);
    });

    it("supplies once the unit has moved, so the units it moved next to can act with full fuel and ammo", () => {
      const { handler } = createWorld({ units: [apc(), unitAt("u1", 6, 5)] });
      expect(handler.plan(supply({ ...apc(), moved: true }))).toBeDefined();
    });

    it("supplies from where the unit is given, before a move there is saved, and not itself on the square it is saved on", () => {
      const world = createWorld({ units: [apc(), unitAt("u1", 7, 5), unitAt("u2", 4, 5)] });
      expect(targetsOf(world, { ...apc(), position: { x: 6, y: 5 } })).toEqual(["u1"]);
    });

    it("skips the move or the attack of a unit that is not held, and supplies the rest", () => {
      const units = [apc(), unitAt("u1", 6, 5), unitAt("u2", 4, 5)];
      const plan = createWorld({ units, moves: [moveOf("u2")], attacks: [attackOf("u1")] }).handler.plan(supply(apc()));
      expect(plan).toMatchObject({ moves: [moveOf("u2")], fuels: [99], attacks: [attackOf("u1")], ammos: [9] });
    });

    it.each([
      ["the unit has no supply", () => ({ world: createWorld({ units: [apc(), unitAt("u1", 6, 5)] }), unit: { ...apc(), supplyId: undefined } })],
      ["the supply of the unit is not held", () => ({ world: createWorld({ units: [apc(), unitAt("u1", 6, 5)], supplies: [] }), unit: apc() })],
      ["the supply definition is not known", () => ({ world: createWorld({ units: [apc(), unitAt("u1", 6, 5)], supplies: [{ ...supplyOf("apc"), definition: key("supply", "ghost") }] }), unit: apc() })],
      ["no unit is beside the unit to supply", () => ({ world: createWorld({ units: [apc(), unitAt("u1", 7, 5)] }), unit: apc() })],
      ["the unit is transported by a transporter", () => ({
        world: createWorld({ units: [apc(), unitAt("u1", 6, 5)], transports: [{ identifier: { id: "transport-1", gameId: "g1", unitId: "lander" }, definition: key("transport", "lander"), unitIds: ["apc"] }] }),
        unit: apc(),
      })],
      ["the unit is not in the game", () => ({ world: createWorld({ units: [apc("g2"), unitAt("u1", 6, 5)] }), unit: apc("g2") })],
      ["the unit has acted", () => ({ world: createWorld({ units: [apc(), unitAt("u1", 6, 5)] }), unit: { ...apc(), acted: true } })],
      ["the unit's player is not in the game", () => ({ world: createWorld({ units: [apc(), unitAt("u1", 6, 5, "p3")] }), unit: { ...apc(), playerId: "p3" } })],
    ])("is refused when %s", (_reason, build) => {
      const { world, unit } = build();
      expect(world.handler.plan(supply(unit))).toBeUndefined();
    });

    it("is refused when it is not the turn of the unit's player", () => {
      expect(createWorld({ units: [apc(), unitAt("u1", 6, 5)] }).handler.plan({ ...supply(apc()), game: { ...game(), playerTurn: 1 } })).toBeUndefined();
    });

    it("saves nothing", () => {
      const { handler, saves } = createWorld({ units: [apc(), unitAt("u1", 6, 5)] });
      handler.plan(supply(apc()));
      expect(saves).toEqual([]);
    });
  });

  describe("preview", () => {
    it("gives the supplying unit as acted, and the moves and attacks of the units it supplies, filled up, and saves nothing", () => {
      const { handler, saves } = createWorld({ units: [apc(), unitAt("u1", 6, 5)] });
      expect(handler.preview(handler.plan(supply(apc()))!)).toEqual({ name: SUPPLY_ACTION, unit: { ...apc(), acted: true }, moves: [moveOf("u1", 99)], attacks: [attackOf("u1", 9)] });
      expect(saves).toEqual([]);
    });
  });

  describe("execute", () => {
    it("saves the supplying unit, then the moves, then the attacks, and gives them with the definition of the supply", () => {
      const { handler, saves, savedMoves, savedAttacks } = createWorld({ units: [apc(), unitAt("u1", 6, 5), unitAt("u2", 4, 5)] });

      const result = executePlan(handler, handler.plan(supply(apc()))!);

      expect(result).toEqual({
        name: SUPPLY_ACTION,
        unit: { ...apc(), acted: true },
        moves: [moveOf("u1", 99), moveOf("u2", 99)],
        attacks: [attackOf("u1", 9), attackOf("u2", 9)],
      });
      expect(saves).toEqual(["unit", "move", "move", "attack", "attack"]);
      expect(savedMoves).toEqual(result.moves);
      expect(savedAttacks).toEqual(result.attacks);
    });

    it("repairs nothing: of the units, only the supplying unit is saved, as acted", () => {
      const { handler, savedUnits } = createWorld({ units: [apc(), unitAt("u1", 6, 5)] });
      executePlan(handler, handler.plan(supply(apc()))!);
      expect(savedUnits).toEqual([{ ...apc(), acted: true }]);
    });

    it("cannot supply again once the unit has supplied", () => {
      const { handler } = createWorld({ units: [apc(), unitAt("u1", 6, 5)] });
      const { unit } = executePlan(handler, handler.plan(supply(apc()))!);
      expect(handler.plan(supply(unit))).toBeUndefined();
    });
  });
});
