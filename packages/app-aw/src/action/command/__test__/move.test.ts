import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  Id,
  ObjectService,
} from "@tac-tics/api";
import type {
  CaptureObject,
  GameObject,
  MoveActionInput,
  MoveActionPlan,
  MoveDefinition,
  MoveObject,
  OutpostObject,
  TeamObject,
  TerrainObject,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { OFF_MAP_POSITION } from "../load";
import { MOVE_ACTION, MoveActionHandlerImpl } from "../move";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const moveDefinition = (name: string, costs: Record<string, number>, outposts: Record<string, number> = {}): MoveDefinition => ({
  definition: key("move", name),
  destroyedWithoutFuel: false,
  cost: [
    ...Object.entries(costs).map(([terrain, cost]) => ({ terrain: key("terrain", terrain), cost })),
    ...Object.entries(outposts).map(([outpost, cost]) => ({ terrain: key("outpost", outpost), cost })),
  ],
});

const infantry: UnitDefinition = {
  definition: key("unit", "infantry"),
  fundsCost: 1000,
  fuelMax: 99,
  fuelDaily: 0,
  moveMax: 3,
  move: key("move", "foot"),
  ignoreDefense: false,
  attacks: [],
  capture: undefined,
  transport: undefined,
  supply: undefined,
  stealth: undefined,
};

const definitions: Definition[] = [
  moveDefinition("foot", { plain: 1, woods: 2, mountain: 3 }, { city: 1 }),
  moveDefinition("tread", { plain: 1, woods: 3 }),
  moveDefinition("free", { plain: 0 }),
  moveDefinition("refund", { plain: -1 }),
  infantry,
];

const terrain = (name: string, x: number, y = 0, mapId = "m1"): TerrainObject => ({
  identifier: { id: `${name}-${x}-${y}`, mapId },
  definition: key("terrain", name),
  position: { x, y },
});

const plain = (x: number) => terrain("plain", x);

/** The transport of the transporter `unitId`, in the game `gameId`, holding the units `unitIds`. */
const transportOf = (unitId: string, unitIds: string[] = [], gameId = "g1"): TransportObject => ({
  identifier: { id: "transport-1", gameId, unitId },
  definition: key("transport", "apc"),
  unitIds,
});

/** The move of the mover, of the move definition `walks`, with `fuel`. */
const move = (fuel = 10, walks = "foot"): MoveObject => ({
  identifier: { id: "walk", gameId: "g1", unitId: "mover" },
  definition: key("move", walks),
  fuel,
});

/**
 * A move handler on a definition service that knows `definitions` and remembers what it was asked for, and an object service that holds `units`,
 * which a saved unit joins or replaces, `transports`, by default an empty transport for each unit that holds one, the move `loaded` of the mover,
 * `captures` and `teams`, none by default. It remembers the scope of every load, every unit and move saved, and every capture deleted, in order.
 */
function createWorld(
  units: UnitObject[] = [],
  loaded: MoveObject = move(),
  transports: TransportObject[] = units.flatMap(({ identifier, transportId }) => (transportId ? [transportOf(identifier.id)] : [])),
  captures: CaptureObject[] = [],
  teams: TeamObject[] = [],
) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const requested: DefinitionKey[] = [];
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      requested.push(requestedKey);
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };

  const stored = [...units];
  const saves: string[] = [];
  const savedUnits: UnitObject[] = [];
  const savedMoves: MoveObject[] = [];
  const deletedCaptures: UnitReferenceId[] = [];
  const loads: string[] = [];
  /** Every save and delete, as "save unit", "delete capture" and so on, in order. */
  const calls: string[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const isLoaded = ({ id, gameId, unitId }: UnitReferenceId) => id === loaded.identifier.id && gameId === loaded.identifier.gameId && unitId === loaded.identifier.unitId;
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      loads.push(scope);
      const objects: BaseObject<Id>[] = scope === "unit" ? stored : scope === "transport" ? transports : scope === "team" ? teams : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, structuredClone(object)])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      loads.push(scope);
      const { id, gameId, unitId } = identifier as UnitReferenceId;
      if (scope === "unit") {
        return structuredClone(stored.find((unit) => unit.identifier.id === id && unit.identifier.gameId === gameId)) as O | undefined;
      }
      if (scope === "capture") {
        return structuredClone(captures.find((capture) => capture.identifier.id === id && capture.identifier.gameId === gameId && capture.identifier.unitId === unitId)) as O | undefined;
      }
      if (scope !== "move") {
        unexpected(`load in the scope "${scope}"`);
      }
      return (isLoaded(identifier as UnitReferenceId) ? structuredClone(loaded) : undefined) as O | undefined;
    },
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "capture") {
        return unexpected(`delete in the scope "${scope}"`);
      }
      calls.push("delete capture");
      deletedCaptures.push(identifier as UnitReferenceId);
      return undefined;
    },
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      calls.push(`save ${scope}`);
      if (scope === "move") {
        loaded = object as unknown as MoveObject;
        savedMoves.push(loaded);
      } else if (scope === "unit") {
        const unit = object as unknown as UnitObject;
        savedUnits.push(unit);
        const index = stored.findIndex(({ identifier }) => identifier.id === unit.identifier.id && identifier.gameId === unit.identifier.gameId);
        stored.splice(index < 0 ? stored.length : index, 1, unit);
      } else {
        unexpected(`save in the scope "${scope}"`);
      }
      return object.identifier;
    },
  };

  return { handler: new MoveActionHandlerImpl(objectService, definitionService), requested, loads, saves, savedUnits, savedMoves, deletedCaptures, calls };
}

const game = (id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1", winId: undefined });

type UnitOptions = { x?: number; y?: number; playerId?: string; gameId?: string; definition?: string; transportId?: string; captureId?: string; stealthId?: string };

const unit = (id: string, { x = 0, y = 0, playerId = "p1", gameId = "g1", definition = "infantry", transportId = undefined, captureId = undefined, stealthId = undefined }: UnitOptions = {}): UnitObject => ({
  identifier: { id, gameId },
  definition: key("unit", definition),
  position: { x, y },
  playerId,
  health: 100,
  moveId: "walk",
  attackIds: [],
  transportId,
  captureId,
  supplyId: undefined,
  stealthId,
  moved: false,
  acted: false,
});

const mover = (options: UnitOptions = {}) => unit("mover", options);
const enemy = (x: number, gameId = "g1") => unit("enemy", { x, playerId: "p2", gameId });
const ally = (x: number) => unit("ally", { x });
/** A transporter of the kind `definition` at `x`, its id the name of its kind, holding its transport. */
const transporter = (definition: string, x: number, options: UnitOptions = {}) => unit(definition, { x, definition, transportId: "transport-1", ...options });
/** A unit the mover carries, off the map. */
const rider = (id = "rider", options: UnitOptions = {}) => unit(id, { ...OFF_MAP_POSITION, ...options });

const multiMove = (who: UnitObject, targets: (TerrainObject | OutpostObject)[], gameId = "g1"): MoveActionInput => ({
  name: MOVE_ACTION,
  game: game(gameId),
  unit: who,
  targets,
  canEndOnAlly: false,
});

/** The move of `who` through `targets`, which may end on an ally. */
const moveOntoAlly = (who: UnitObject, targets: (TerrainObject | OutpostObject)[]): MoveActionInput => ({ ...multiMove(who, targets), canEndOnAlly: true });

/** The plan of `actionInput` in `world`, holding those of `units` on the squares of the path as the hidden units there, which interrupt the move. */
const planWithOthers = ({ handler }: ReturnType<typeof createWorld>, actionInput: MoveActionInput, units: UnitObject[]): MoveActionPlan => ({
  ...handler.plan(actionInput)!,
  others: actionInput.targets.flatMap(({ position }) =>
    units.filter((unit) => unit.identifier.gameId === actionInput.game.identifier.id && unit.position.x === position.x && unit.position.y === position.y),
  ),
});

/** The paths the move handler refuses, and why. */
const refused: [reason: string, build: () => { world: ReturnType<typeof createWorld>; actionInput: MoveActionInput }][] = [
  ["the path is empty", () => ({ world: createWorld(), actionInput: multiMove(mover(), []) })],
  ["the unit has already moved", () => ({ world: createWorld(), actionInput: multiMove({ ...mover(), moved: true }, [plain(1)]) })],
  ["the unit has already acted", () => ({ world: createWorld(), actionInput: multiMove({ ...mover(), acted: true }, [plain(1)]) })],
  ["a square is not next to the one before it", () => ({ world: createWorld(), actionInput: multiMove(mover(), [plain(1), plain(3)]) })],
  ["the whole path costs more than the move range", () => ({ world: createWorld(), actionInput: multiMove(mover(), [terrain("woods", 1), terrain("woods", 2)]) })],
  ["an enemy is on the path", () => ({ world: createWorld([enemy(2)]), actionInput: multiMove(mover(), [plain(1), plain(2)]) })],
  ["the path ends on an ally, for a move that may not end on one", () => ({ world: createWorld([ally(2)]), actionInput: multiMove(mover(), [plain(1), plain(2)]) })],
  ["the path ends on a transporter, for a move that may not end on an ally", () => ({ world: createWorld([transporter("apc", 2)]), actionInput: multiMove(mover(), [plain(1), plain(2)]) })],
  ["the path ends on an enemy, even for a move that may end on an ally", () => ({ world: createWorld([enemy(2)]), actionInput: moveOntoAlly(mover(), [plain(1), plain(2)]) })],
  ["the unit runs out of fuel partway", () => ({ world: createWorld([], move(2)), actionInput: multiMove(mover(), [plain(1), plain(2), plain(3)]) })],
  ["a square costs more than the unit has fuel", () => ({ world: createWorld([], move(1)), actionInput: multiMove(mover(), [terrain("woods", 1)]) })],
  ["the unit's move cannot enter a square", () => ({ world: createWorld([], move(10, "tread")), actionInput: multiMove(mover(), [terrain("mountain", 1)]) })],
  ["the unit is not defined", () => ({ world: createWorld(), actionInput: multiMove(mover({ definition: "ghost" }), [plain(1)]) })],
  ["the unit's move is not held", () => ({ world: createWorld(), actionInput: multiMove({ ...mover(), moveId: "nowhere" }, [plain(1)]) })],
  ["the unit's move is not defined", () => ({ world: createWorld([], move(10, "nowhere")), actionInput: multiMove(mover(), [plain(1)]) })],
  ["the unit is in another game", () => ({ world: createWorld(), actionInput: multiMove(mover({ gameId: "g2" }), [plain(1)]) })],
  ["a square is on the map of another game", () => ({ world: createWorld(), actionInput: multiMove(mover(), [terrain("plain", 1, 0, "m2")]) })],
  ["the move is for another game than the unit's", () => ({ world: createWorld(), actionInput: multiMove(mover(), [plain(1)], "g2") })],
  ["the unit is transported by a transporter", () => ({ world: createWorld([transporter("apc", 5)], move(), [transportOf("apc", ["mover"])]), actionInput: multiMove(mover(), [plain(1)]) })],
];

describe("MOVE_ACTION", () => {
  it("is the action named move", () => {
    expect(MOVE_ACTION).toBe("move");
  });
});

describe("MoveActionHandlerImpl", () => {
  describe("plan", () => {
    it("is true for a path of adjacent squares that fits the move range and the fuel", () => {
      expect(createWorld().handler.plan(multiMove(mover(), [plain(1), plain(2), plain(3)]))).toBeDefined();
    });

    it.each(refused)("is false when %s", (_reason, build) => {
      const { world, actionInput } = build();
      expect(world.handler.plan(actionInput)).toBeUndefined();
    });

    it.each([
      ["an ally", () => ally(1)],
      ["an enemy in another game", () => enemy(2, "g2")],
    ])("is true when %s is on the path", (_name, build) => {
      expect(createWorld([build()]).handler.plan(multiMove(mover(), [plain(1), plain(2)]))).toBeDefined();
    });

    it("is true for a path that uses all the fuel there is", () => {
      expect(createWorld([], move(3)).handler.plan(multiMove(mover(), [plain(1), plain(2), plain(3)]))).toBeDefined();
    });

    it("holds the unit, the squares of the path, the move of the unit, none of the units the player can see on the path, and the cost of each square", () => {
      const actionInput = multiMove(mover(), [plain(1), terrain("woods", 2)]);
      expect(createWorld([mover(), ally(1), ally(4)]).handler.plan(actionInput)).toEqual({
        name: MOVE_ACTION,
        unit: mover(),
        targets: actionInput.targets,
        move: move(),
        others: [],
        costs: [1, 2],
        capture: undefined,
      });
    });

    it("holds no units for a path of empty squares", () => {
      expect(createWorld().handler.plan(multiMove(mover(), [plain(1), plain(2)]))?.others).toEqual([]);
    });

    it("does not hold the unit itself on the square it started from", () => {
      expect(createWorld([mover()]).handler.plan(multiMove(mover(), [plain(1), plain(0)]))?.others).toEqual([]);
    });

    it("does not hold the units of another game on the path", () => {
      expect(createWorld([enemy(1, "g2")]).handler.plan(multiMove(mover(), [plain(1), plain(2)]))?.others).toEqual([]);
    });

    it("holds neither the transporter at the end of the path, which the player can see, nor a unit it holds, which is off the map", () => {
      const lander = transporter("lander", 1);
      expect(createWorld([rider(), lander], move(), [transportOf("lander", ["rider"])]).handler.plan(moveOntoAlly(mover(), [plain(1)]))?.others).toEqual([]);
    });

    it("is true when only a transport of another game holds a unit with the unit's id", () => {
      expect(createWorld([], move(), [transportOf("transporter", ["mover"], "g2")]).handler.plan(multiMove(mover(), [plain(1)]))).toBeDefined();
    });

    it("is true for an outpost of the game, and false for an outpost of another game", () => {
      const city = (gameId: string): OutpostObject => ({ identifier: { id: "city-1-0", gameId }, definition: key("outpost", "city"), position: { x: 1, y: 0 }, playerId: undefined, deployId: undefined });
      expect(createWorld().handler.plan(multiMove(mover(), [city("g1")]))).toBeDefined();
      expect(createWorld().handler.plan(multiMove(mover(), [city("g2")]))).toBeUndefined();
    });

    describe("adjacency", () => {
      it.each([[6, 5], [4, 5], [5, 6], [5, 4]])("is true for a first square at (%i, %i), next to the unit at (5, 5)", (x, y) => {
        expect(createWorld().handler.plan(multiMove(mover({ x: 5, y: 5 }), [terrain("plain", x, y)]))).toBeDefined();
      });

      it.each([[5, 5], [7, 5], [5, 7], [6, 6], [4, 4], [0, 0]])("is false for a first square at (%i, %i), which is not next to the unit at (5, 5)", (x, y) => {
        expect(createWorld().handler.plan(multiMove(mover({ x: 5, y: 5 }), [terrain("plain", x, y)]))).toBeUndefined();
      });
    });

    describe("the cost", () => {
      it("is accepted below zero, which adds fuel", () => {
        expect(createWorld([], move(10, "refund")).handler.plan(multiMove(mover(), [plain(1)]))).toBeDefined();
      });

      it("is accepted at nothing, even with no fuel", () => {
        expect(createWorld([], move(0, "free")).handler.plan(multiMove(mover(), [plain(1)]))).toBeDefined();
      });

      it.each([[2, true], [3, true], [60, true], [1, false], [0, false]])("with %i fuel, of a square that costs 2, is accepted: %s", (fuel, allowed) => {
        expect(createWorld([], move(fuel)).handler.plan(multiMove(mover(), [terrain("woods", 1)])) !== undefined).toBe(allowed);
      });
    });

    describe("lookups", () => {
      it("asks for the definitions of the unit and its move once, whatever the length of the path, and not for those of the units on it", () => {
        const { handler, requested } = createWorld([ally(1)]);
        handler.plan(multiMove(mover(), [plain(1), plain(2), plain(3)]));
        expect(requested).toEqual([key("unit", "infantry"), key("move", "foot")]);
      });

      it("loads the teams, the transports, the units and the move of the game once, whatever the length of the path", () => {
        const { handler, loads } = createWorld();
        handler.plan(multiMove(mover(), [plain(1), plain(2), plain(3)]));
        expect([...loads].sort()).toEqual(["move", "team", "transport", "unit"]);
      });

      it.each([
        ["the unit is transported by a transporter", () => ({ world: createWorld([transporter("apc", 5)], move(), [transportOf("apc", ["mover"])]), actionInput: multiMove(mover(), [plain(1)]) })],
        ["the unit is in another game", () => ({ world: createWorld(), actionInput: multiMove(mover({ gameId: "g2" }), [plain(1)]) })],
      ])("asks for no definition when %s", (_reason, build) => {
        const { world, actionInput } = build();
        world.handler.plan(actionInput);
        expect(world.requested).toEqual([]);
      });

      it("does not ask for the definition of a move it does not hold", () => {
        const { handler, requested } = createWorld();
        handler.plan(multiMove({ ...mover(), moveId: "nowhere" }, [plain(1)]));
        expect(requested).toEqual([key("unit", "infantry")]);
      });
    });

    it("changes nothing and saves nothing", () => {
      const { handler, saves } = createWorld();
      const actionInput = multiMove(mover(), [plain(1), plain(2)]);
      const before = structuredClone(actionInput);
      handler.plan(actionInput);
      expect(actionInput).toEqual(before);
      expect(saves).toEqual([]);
    });
  });

  describe("preview", () => {
    it("gives the unit at the end of the path, as moved, its move with the cost of the whole path taken off its fuel, and no interruption", () => {
      const { handler } = createWorld();
      expect(handler.preview(handler.plan(multiMove(mover(), [terrain("woods", 1), plain(2)]))!)).toEqual({
        name: MOVE_ACTION,
        unit: { ...mover(), position: { x: 2, y: 0 }, moved: true },
        move: move(7),
        interrupted: false,
        capture: undefined,
      });
    });

    it("stops before an enemy the plan holds on the path, giving the unit where it stopped, with the cost of the squares walked taken off its fuel, as interrupted", () => {
      const world = createWorld();
      expect(world.handler.preview(planWithOthers(world, multiMove(mover(), [plain(1), plain(2), plain(3)]), [enemy(2)]))).toEqual({
        name: MOVE_ACTION,
        unit: { ...mover(), position: { x: 1, y: 0 }, moved: true },
        move: move(9),
        interrupted: true,
        capture: undefined,
      });
    });

    it("finds the unit on each square by its position, whatever the order of the units the plan holds", () => {
      const { handler } = createWorld();
      const plan = { ...handler.plan(multiMove(mover(), [plain(1), plain(2), plain(3)]))!, others: [enemy(3), enemy(2)] };
      expect(handler.preview(plan)).toEqual({ name: MOVE_ACTION, unit: { ...mover(), position: { x: 1, y: 0 }, moved: true }, move: move(9), interrupted: true, capture: undefined });
    });

    it("gives the unit on its own square, as moved, with all its fuel, as interrupted, when the plan holds an enemy on the first square", () => {
      const world = createWorld();
      expect(world.handler.preview(planWithOthers(world, multiMove(mover(), [plain(1), plain(2)]), [enemy(1)]))).toEqual({ name: MOVE_ACTION, unit: { ...mover(), moved: true }, move: move(), interrupted: true, capture: undefined });
    });

    it.each([
      ["an ally", () => ally(1)],
      ["an enemy in another game", () => enemy(1, "g2")],
    ])("passes through %s", (_name, build) => {
      const { handler } = createWorld([build()]);
      expect(handler.preview(handler.plan(multiMove(mover(), [plain(1), plain(2)]))!).unit.position).toEqual({ x: 2, y: 0 });
    });

    it.each([["plain", 1], ["woods", 2], ["mountain", 3]])("takes the cost of the %s, %i, off the fuel", (name, cost) => {
      const { handler } = createWorld();
      expect(handler.preview(handler.plan(multiMove(mover(), [terrain(name, 0, 1)]))!).move.fuel).toBe(10 - cost);
    });

    it("gives the same result every time, since nothing is spent", () => {
      const { handler } = createWorld([], move(1));
      const actionInput = multiMove(mover(), [plain(1)]);
      const first = handler.preview(handler.plan(actionInput)!);
      expect(handler.preview(handler.plan(actionInput)!)).toEqual(first);
      expect(handler.plan(actionInput)).toBeDefined();
    });

    it("gives the result that execute commits", () => {
      const actionInput = () => multiMove(mover(), [plain(1), plain(2), plain(3)]);
      const world = createWorld();
      const other = createWorld();
      expect(world.handler.preview(planWithOthers(world, actionInput(), [enemy(3)]))).toEqual(executePlan(other.handler, planWithOthers(other, actionInput(), [enemy(3)])));
    });

    it("saves nothing", () => {
      const { handler, saves } = createWorld();
      handler.preview(handler.plan(multiMove(mover(), [plain(1), plain(2)]))!);
      expect(saves).toEqual([]);
    });

    it.each(refused)("gives nothing when %s", (_reason, build) => {
      const { world } = build();
      expect(world.saves).toEqual([]);
    });
  });

  describe("execute", () => {
    it("gives the unit at the end of the path, as moved, and its move with the cost of the whole path taken off its fuel", () => {
      expect(executePlan(createWorld().handler, createWorld().handler.plan(multiMove(mover(), [plain(1), plain(2)]))!)).toEqual({
        name: MOVE_ACTION,
        unit: { ...mover(), position: { x: 2, y: 0 }, moved: true },
        move: move(8),
        interrupted: false,
        capture: undefined,
      });
    });

    it("saves the move once, with the cost of the whole path taken off its fuel, then the unit once, at the end of the path, as moved", () => {
      const { handler, saves, savedUnits, savedMoves } = createWorld();
      executePlan(handler, handler.plan(multiMove(mover(), [plain(1), plain(2)]))!);
      expect(saves).toEqual(["move", "unit"]);
      expect(savedMoves.map(({ fuel }) => fuel)).toEqual([8]);
      expect(savedUnits.map(({ position, moved }) => [position, moved])).toEqual([[{ x: 2, y: 0 }, true]]);
    });

    it("leaves the rest of the unit and its move as they were", () => {
      const { handler, savedUnits, savedMoves } = createWorld();
      const start = mover();
      executePlan(handler, handler.plan(multiMove(start, [plain(1), plain(2)]))!);
      expect(savedUnits.at(-1)).toEqual({ ...start, position: { x: 2, y: 0 }, moved: true });
      expect(savedMoves.at(-1)).toEqual({ ...move(), fuel: 8 });
    });

    it("stops before an enemy the plan holds on the path, and saves the unit where it stopped, as moved", () => {
      const world = createWorld();
      const { handler, savedUnits, savedMoves } = world;
      executePlan(handler, planWithOthers(world, multiMove(mover(), [plain(1), plain(2), plain(3)]), [enemy(2)]));
      expect(savedUnits.map(({ identifier, position, moved }) => [identifier.id, position, moved])).toEqual([["mover", { x: 1, y: 0 }, true]]);
      expect(savedMoves.map(({ fuel }) => fuel)).toEqual([9]);
    });

    it("marks the unit as moved even when an enemy the plan holds on the first square keeps it where it is", () => {
      const world = createWorld();
      const { handler, savedUnits, savedMoves } = world;
      const start = mover();
      executePlan(handler, planWithOthers(world, multiMove(start, [plain(1), plain(2)]), [enemy(1)]));
      expect(savedUnits).toEqual([{ ...start, moved: true }]);
      expect(savedMoves).toEqual([move()]);
    });

    it("stops on an ally's square when the plan holds an enemy on the next one", () => {
      const world = createWorld([ally(1)]);
      const { handler, savedUnits } = world;
      executePlan(handler, planWithOthers(world, multiMove(mover(), [plain(1), plain(2)]), [enemy(2)]));
      expect(savedUnits.at(-1)?.position).toEqual(ally(1).position);
    });

    it("gives the unit its own position, not the square's", () => {
      const { handler, savedUnits } = createWorld();
      const next = plain(1);
      executePlan(handler, handler.plan(multiMove(mover(), [next]))!);
      expect(savedUnits[0].position).not.toBe(next.position);
      savedUnits[0].position.x = 99;
      expect(next.position).toEqual({ x: 1, y: 0 });
    });

    it("cannot move the unit again once it has moved", () => {
      const { handler, savedUnits } = createWorld();
      executePlan(handler, handler.plan(multiMove(mover(), [plain(1)]))!);
      expect(handler.plan(multiMove(savedUnits.at(-1)!, [plain(2)]))).toBeUndefined();
    });

    it("does not change the action it was given", () => {
      const { handler } = createWorld();
      const actionInput = multiMove(mover(), [plain(1), plain(2)]);
      const before = structuredClone(actionInput);
      executePlan(handler, handler.plan(actionInput)!);
      expect(actionInput).toEqual(before);
    });

    it.each(refused)("gives nothing and saves nothing when %s", (_reason, build) => {
      const { world } = build();
      expect(world.saves).toEqual([]);
    });
  });

  describe("a move that may end on an ally", () => {
    it("plans a path that ends on an ally, without holding it, since the player can see it", () => {
      expect(createWorld([transporter("apc", 2)]).handler.plan(moveOntoAlly(mover(), [plain(1), plain(2)]))?.others).toEqual([]);
    });

    it("ends on any ally, transporter or not: what the ally does with the unit is left to the action after the move", () => {
      expect(createWorld([ally(2)]).handler.plan(moveOntoAlly(mover(), [plain(1), plain(2)]))).toBeDefined();
    });

    it("may end on an empty square all the same, past an ally, for the action after the move to refuse", () => {
      const { handler } = createWorld([ally(1)]);
      expect(handler.preview(handler.plan(moveOntoAlly(mover(), [plain(1), plain(2)]))!).unit.position).toEqual({ x: 2, y: 0 });
    });

    it("previews the unit on the ally's square, as moved, still on the map: the load is left to the action after the move", () => {
      const { handler } = createWorld([transporter("apc", 2)]);
      expect(handler.preview(handler.plan(moveOntoAlly(mover(), [plain(1), plain(2)]))!)).toEqual({
        name: MOVE_ACTION,
        unit: { ...mover(), position: { x: 2, y: 0 }, moved: true },
        move: move(8),
        interrupted: false,
        capture: undefined,
      });
    });

    it("saves the move, then the unit on the ally's square, and nothing of the ally", () => {
      const { handler, saves, savedUnits } = createWorld([transporter("apc", 2)]);
      executePlan(handler, handler.plan(moveOntoAlly(mover(), [plain(1), plain(2)]))!);
      expect(saves).toEqual(["move", "unit"]);
      expect(savedUnits).toEqual([{ ...mover(), position: { x: 2, y: 0 }, moved: true }]);
    });

    it("leaves the unit short of the ally's square when an enemy the plan holds interrupts the move", () => {
      const world = createWorld([transporter("apc", 2)]);
      const result = world.handler.preview(planWithOthers(world, moveOntoAlly(mover(), [plain(1), plain(2)]), [enemy(1), transporter("apc", 2)]));
      expect(result).toMatchObject({ interrupted: true, unit: { position: { x: 0, y: 0 } } });
    });
  });

  describe("transported units", () => {
    it("saves only the move and the unit when the unit carries units: they stay in its transport, off the map", () => {
      const { handler, saves } = createWorld([rider()], move(), [transportOf("mover", ["rider"])]);
      executePlan(handler, handler.plan(multiMove(mover({ transportId: "transport-1" }), [plain(1)]))!);
      expect(saves).toEqual(["move", "unit"]);
    });

    it("is not stopped by the units it carries, which are off the map, even on the square it started from", () => {
      const { handler } = createWorld([rider()], move(), [transportOf("mover", ["rider"])]);
      expect(handler.plan(multiMove(mover({ transportId: "transport-1" }), [plain(1), plain(0)]))).toBeDefined();
    });
  });

  describe("a capture the unit makes", () => {
    /** The capture of the city under the mover in the game `gameId`, with 10 health left. */
    const capture = (gameId = "g1"): CaptureObject => ({ identifier: { id: "capture-1", gameId, unitId: "mover" }, definition: key("capture", "infantry"), health: 10 });
    const capturer = () => mover({ captureId: "capture-1" });

    it("is given up when the unit leaves the outpost: the unit no longer names it, and it is deleted after the unit is saved", () => {
      const { handler, calls, deletedCaptures, savedUnits } = createWorld([], move(), [], [capture()]);

      const result = executePlan(handler, handler.plan(multiMove(capturer(), [plain(1)]))!);

      expect(result.capture).toEqual(capture());
      expect(savedUnits[0].captureId).toBeUndefined();
      expect(deletedCaptures).toEqual([capture().identifier]);
      expect(calls).toEqual(["save move", "save unit", "delete capture"]);
    });

    it("is given up when the unit leaves the outpost for the square of an ally, on a move that may end on one", () => {
      const { handler, deletedCaptures, savedUnits } = createWorld([transporter("apc", 1)], move(), [transportOf("apc")], [capture()]);
      executePlan(handler, handler.plan(moveOntoAlly(capturer(), [plain(1)]))!);
      expect(deletedCaptures).toEqual([capture().identifier]);
      expect(savedUnits.find(({ identifier }) => identifier.id === "mover")?.captureId).toBeUndefined();
    });

    it("is previewed as given up, and nothing is saved or deleted", () => {
      const { handler, calls } = createWorld([], move(), [], [capture()]);
      const result = handler.preview(handler.plan(multiMove(capturer(), [plain(1)]))!);
      expect(result.capture).toEqual(capture());
      expect(result.unit.captureId).toBeUndefined();
      expect(calls).toEqual([]);
    });

    it("is kept when an enemy stops the unit before it leaves the square", () => {
      const world = createWorld([], move(), [], [capture()]);
      const result = world.handler.preview(planWithOthers(world, multiMove(capturer(), [plain(1)]), [enemy(1)]));
      expect(result).toMatchObject({ interrupted: true, unit: { position: { x: 0, y: 0 }, captureId: "capture-1" } });
      expect(result.capture).toBeUndefined();
      world.handler.commit(result);
      expect(world.deletedCaptures).toEqual([]);
    });

    it("is not deleted for a unit that makes none", () => {
      const { handler, calls } = createWorld([], move(), [], [capture()]);
      executePlan(handler, handler.plan(multiMove(mover(), [plain(1)]))!);
      expect(calls).toEqual(["save move", "save unit"]);
    });

    it("is only the unit's own, in the game of the move: a capture of its id in another game is not given up", () => {
      const { handler, deletedCaptures } = createWorld([], move(), [], [capture("g2")]);
      expect(executePlan(handler, handler.plan(multiMove(capturer(), [plain(1)]))!).capture).toBeUndefined();
      expect(deletedCaptures).toEqual([]);
    });
  });
});

describe("MoveActionHandlerImpl with an enemy in stealth", () => {
  /** An enemy in stealth at `x`. */
  const hidden = (x: number) => unit("enemy", { x, playerId: "p2", stealthId: "stealth-1" });

  it("plans a path through an enemy in stealth that none of the player's units is next to, and interrupts the move on the square before it", () => {
    const world = createWorld([mover(), hidden(2)]);

    const plan = world.handler.plan(multiMove(mover(), [plain(1), plain(2), plain(3)]))!;

    expect(plan.others).toEqual([hidden(2)]);
    expect(world.handler.preview(plan)).toMatchObject({ unit: { position: { x: 1, y: 0 }, moved: true }, interrupted: true });
  });

  it("plans a path that ends on an enemy in stealth the player cannot see, and interrupts the move before it", () => {
    const world = createWorld([mover(), hidden(2)]);

    const plan = world.handler.plan(multiMove(mover(), [plain(1), plain(2)]))!;

    expect(world.handler.preview(plan)).toMatchObject({ unit: { position: { x: 1, y: 0 } }, interrupted: true });
  });

  it("refuses a path through an enemy in stealth next to one of the player's units, which they can see, the mover or another", () => {
    expect(createWorld([mover(), hidden(1)]).handler.plan(multiMove(mover(), [plain(1), plain(2)]))).toBeUndefined();
    expect(createWorld([mover(), ally(3), hidden(2)]).handler.plan(multiMove(mover(), [plain(1), plain(2)]))).toBeUndefined();
  });
});

describe("MoveActionHandlerImpl with teams", () => {
  /** The teams of a game of teams: p1 and p3 on team-1, and p2 on team-2. */
  const teams: TeamObject[] = [
    { identifier: { id: "team-1", gameId: "g1" }, definition: key("team", "2-player"), playerIds: ["p1", "p3"] },
    { identifier: { id: "team-2", gameId: "g1" }, definition: key("team", "2-player"), playerIds: ["p2"] },
  ];
  /** A unit of the teammate p3 at `x`. */
  const teammate = (x: number) => unit("teammate", { x, playerId: "p3" });

  it("passes through a unit of a teammate", () => {
    const { handler } = createWorld([teammate(1)], move(), [], [], teams);

    expect(handler.preview(handler.plan(multiMove(mover(), [plain(1), plain(2)]))!)).toMatchObject({ unit: { position: { x: 2, y: 0 } }, interrupted: false });
  });

  it("refuses a path that ends on a unit of a teammate, for a move that may not end on an ally", () => {
    expect(createWorld([teammate(2)], move(), [], [], teams).handler.plan(multiMove(mover(), [plain(1), plain(2)]))).toBeUndefined();
  });

  it("refuses a path through a unit of a player on another team", () => {
    expect(createWorld([enemy(1)], move(), [], [], teams).handler.plan(multiMove(mover(), [plain(1), plain(2)]))).toBeUndefined();
  });

  it("refuses a path through an enemy in stealth next to a unit of a teammate, which the team can see", () => {
    const hidden = unit("enemy", { x: 2, playerId: "p2", stealthId: "stealth-1" });

    expect(createWorld([teammate(3), hidden], move(), [], [], teams).handler.plan(multiMove(mover(), [plain(1), plain(2)]))).toBeUndefined();
  });
});
