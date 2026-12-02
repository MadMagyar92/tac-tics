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
  TerrainObject,
  TransportDefinition,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { OFF_MAP_POSITION } from "../load";
import { MOVE_ACTION, MoveActionHandler } from "../move";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const moveDefinition = (name: string, costs: Record<string, number>, outposts: Record<string, number> = {}): MoveDefinition => ({
  definition: key("move", name),
  cost: [
    ...Object.entries(costs).map(([terrain, cost]) => ({ terrain: key("terrain", terrain), cost })),
    ...Object.entries(outposts).map(([outpost, cost]) => ({ terrain: key("outpost", outpost), cost })),
  ],
});

const infantry: UnitDefinition = {
  definition: key("unit", "infantry"),
  fundsCost: 1000,
  visionMax: 2,
  fuelMax: 99,
  moveMax: 3,
  move: key("move", "foot"),
  attacks: [],
  capture: undefined,
  transport: undefined,
  supply: undefined,
};

/** A transporter of the kind `name`, which names the transport definition of its own name. */
const transporterDefinition = (name: string): UnitDefinition => ({ ...infantry, definition: key("unit", name), transport: key("transport", name) });

const transportDefinition = (name: string, maxUnits: number, allowed: string[]): TransportDefinition => ({
  definition: key("transport", name),
  maxUnits,
  allowed: allowed.map((unit) => ({ unit: key("unit", unit) })),
});

const definitions: Definition[] = [
  moveDefinition("foot", { plain: 1, woods: 2, mountain: 3 }, { city: 1 }),
  moveDefinition("tread", { plain: 1, woods: 3 }),
  moveDefinition("free", { plain: 0 }),
  moveDefinition("refund", { plain: -1 }),
  infantry,
  transporterDefinition("apc"),
  transporterDefinition("lander"),
  transportDefinition("apc", 1, ["infantry"]),
  transportDefinition("lander", 2, ["infantry", "apc"]),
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
 * A move handler on a real load handler, a definition service that knows `definitions` and remembers what it was asked for,
 * and an object service that holds `units` and `transports`, by default an empty transport for each unit that holds one,
 * which a saved unit or transport joins or replaces, the move `loaded` of the mover, and `captures`. It remembers the scope of every load,
 * every unit, move and transport saved, and every capture deleted, in order.
 */
function createWorld(
  units: UnitObject[] = [],
  loaded: MoveObject = move(),
  transports: TransportObject[] = units.flatMap(({ identifier, transportId }) => (transportId ? [transportOf(identifier.id)] : [])),
  captures: CaptureObject[] = [],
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
  const storedTransports = [...transports];
  const saves: string[] = [];
  const savedUnits: UnitObject[] = [];
  const savedMoves: MoveObject[] = [];
  const savedTransports: TransportObject[] = [];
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
      const objects: BaseObject<Id>[] = scope === "unit" ? stored : scope === "transport" ? storedTransports : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, structuredClone(object)])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      loads.push(scope);
      const { id, gameId, unitId } = identifier as UnitReferenceId;
      if (scope === "unit") {
        return structuredClone(stored.find((unit) => unit.identifier.id === id && unit.identifier.gameId === gameId)) as O | undefined;
      }
      if (scope === "transport") {
        return structuredClone(storedTransports.find((transport) => transport.identifier.id === id && transport.identifier.gameId === gameId && transport.identifier.unitId === unitId)) as O | undefined;
      }
      if (scope === "capture") {
        return structuredClone(captures.find((capture) => capture.identifier.id === id && capture.identifier.gameId === gameId && capture.identifier.unitId === unitId)) as O | undefined;
      }
      if (scope !== "move") {
        unexpected(`load in the scope "${scope}"`);
      }
      return (isLoaded(identifier as UnitReferenceId) ? structuredClone(loaded) : undefined) as O | undefined;
    },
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
      } else if (scope === "transport") {
        const transport = object as unknown as TransportObject;
        savedTransports.push(transport);
        const index = storedTransports.findIndex(({ identifier }) => identifier.unitId === transport.identifier.unitId && identifier.id === transport.identifier.id);
        storedTransports.splice(index < 0 ? storedTransports.length : index, 1, transport);
      } else {
        unexpected(`save in the scope "${scope}"`);
      }
      return object.identifier;
    },
  };

  return { handler: new MoveActionHandler(objectService, definitionService), requested, loads, saves, savedUnits, savedMoves, savedTransports, deletedCaptures, calls };
}

const game = (id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1" });

type UnitOptions = { x?: number; y?: number; playerId?: string; gameId?: string; definition?: string; transportId?: string; captureId?: string };

const unit = (id: string, { x = 0, y = 0, playerId = "p1", gameId = "g1", definition = "infantry", transportId = undefined, captureId = undefined }: UnitOptions = {}): UnitObject => ({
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
});

/** The plan of `actionInput` in `world`, holding those of `units` on the squares of the path in place of the units there. */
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
  ["the path ends on an ally that is not a transporter", () => ({ world: createWorld([ally(2)]), actionInput: multiMove(mover(), [plain(1), plain(2)]) })],
  ["the path ends on a transporter that cannot load the unit", () => ({ world: createWorld([transporter("apc", 2)], move(), [transportOf("apc", ["rider"])]), actionInput: multiMove(mover(), [plain(1), plain(2)]) })],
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

describe("MoveActionHandler", () => {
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

    it("holds the unit, the squares of the path, the move of the unit, the units on the squares of the path alone, and the cost of each square", () => {
      const other = ally(1);
      const actionInput = multiMove(mover(), [plain(1), terrain("woods", 2)]);
      expect(createWorld([mover(), other, ally(4)]).handler.plan(actionInput)).toEqual({
        name: MOVE_ACTION,
        unit: mover(),
        targets: actionInput.targets,
        move: move(),
        others: [other],
        costs: [1, 2],
        transport: undefined,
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

    it("holds the transporter at the end of the path, not a unit it holds, which is off the map", () => {
      const lander = transporter("lander", 1);
      expect(createWorld([rider(), lander], move(), [transportOf("lander", ["rider"])]).handler.plan(multiMove(mover(), [plain(1)]))?.others).toEqual([lander]);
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

      it("loads the transports, the units and the move of the game once, whatever the length of the path", () => {
        const { handler, loads } = createWorld();
        handler.plan(multiMove(mover(), [plain(1), plain(2), plain(3)]));
        expect([...loads].sort()).toEqual(["move", "transport", "unit"]);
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
        transport: undefined,
      });
    });

    it("stops before an enemy the plan holds on the path, giving the unit where it stopped, with the cost of the squares walked taken off its fuel, as interrupted", () => {
      const world = createWorld();
      expect(world.handler.preview(planWithOthers(world, multiMove(mover(), [plain(1), plain(2), plain(3)]), [enemy(2)]))).toEqual({
        name: MOVE_ACTION,
        unit: { ...mover(), position: { x: 1, y: 0 }, moved: true },
        move: move(9),
        interrupted: true,
        transport: undefined,
      });
    });

    it("finds the unit on each square by its position, whatever the order of the units the plan holds", () => {
      const { handler } = createWorld();
      const plan = { ...handler.plan(multiMove(mover(), [plain(1), plain(2), plain(3)]))!, others: [enemy(3), ally(1)] };
      expect(handler.preview(plan)).toEqual({ name: MOVE_ACTION, unit: { ...mover(), position: { x: 2, y: 0 }, moved: true }, move: move(8), interrupted: true, transport: undefined });
    });

    it("gives the unit on its own square, as moved, with all its fuel, as interrupted, when the plan holds an enemy on the first square", () => {
      const world = createWorld();
      expect(world.handler.preview(planWithOthers(world, multiMove(mover(), [plain(1), plain(2)]), [enemy(1)]))).toEqual({ name: MOVE_ACTION, unit: { ...mover(), moved: true }, move: move(), interrupted: true, transport: undefined });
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
      expect(world.handler.preview(planWithOthers(world, actionInput(), [enemy(3)]))).toEqual(other.handler.execute(planWithOthers(other, actionInput(), [enemy(3)])));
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
      expect(createWorld().handler.execute(createWorld().handler.plan(multiMove(mover(), [plain(1), plain(2)]))!)).toEqual({
        name: MOVE_ACTION,
        unit: { ...mover(), position: { x: 2, y: 0 }, moved: true },
        move: move(8),
        interrupted: false,
        transport: undefined,
      });
    });

    it("saves the move once, with the cost of the whole path taken off its fuel, then the unit once, at the end of the path, as moved", () => {
      const { handler, saves, savedUnits, savedMoves } = createWorld();
      handler.execute(handler.plan(multiMove(mover(), [plain(1), plain(2)]))!);
      expect(saves).toEqual(["move", "unit"]);
      expect(savedMoves.map(({ fuel }) => fuel)).toEqual([8]);
      expect(savedUnits.map(({ position, moved }) => [position, moved])).toEqual([[{ x: 2, y: 0 }, true]]);
    });

    it("leaves the rest of the unit and its move as they were", () => {
      const { handler, savedUnits, savedMoves } = createWorld();
      const start = mover();
      handler.execute(handler.plan(multiMove(start, [plain(1), plain(2)]))!);
      expect(savedUnits.at(-1)).toEqual({ ...start, position: { x: 2, y: 0 }, moved: true });
      expect(savedMoves.at(-1)).toEqual({ ...move(), fuel: 8 });
    });

    it("stops before an enemy the plan holds on the path, and saves the unit where it stopped, as moved", () => {
      const world = createWorld();
      const { handler, savedUnits, savedMoves } = world;
      handler.execute(planWithOthers(world, multiMove(mover(), [plain(1), plain(2), plain(3)]), [enemy(2)]));
      expect(savedUnits.map(({ identifier, position, moved }) => [identifier.id, position, moved])).toEqual([["mover", { x: 1, y: 0 }, true]]);
      expect(savedMoves.map(({ fuel }) => fuel)).toEqual([9]);
    });

    it("marks the unit as moved even when an enemy the plan holds on the first square keeps it where it is", () => {
      const world = createWorld();
      const { handler, savedUnits, savedMoves } = world;
      const start = mover();
      handler.execute(planWithOthers(world, multiMove(start, [plain(1), plain(2)]), [enemy(1)]));
      expect(savedUnits).toEqual([{ ...start, moved: true }]);
      expect(savedMoves).toEqual([move()]);
    });

    it("stops on an ally's square when the plan holds an enemy on the next one", () => {
      const world = createWorld([ally(1)]);
      const { handler, savedUnits } = world;
      handler.execute(planWithOthers(world, multiMove(mover(), [plain(1), plain(2)]), [ally(1), enemy(2)]));
      expect(savedUnits.at(-1)?.position).toEqual(ally(1).position);
    });

    it("gives the unit its own position, not the square's", () => {
      const { handler, savedUnits } = createWorld();
      const next = plain(1);
      handler.execute(handler.plan(multiMove(mover(), [next]))!);
      expect(savedUnits[0].position).not.toBe(next.position);
      savedUnits[0].position.x = 99;
      expect(next.position).toEqual({ x: 1, y: 0 });
    });

    it("cannot move the unit again once it has moved", () => {
      const { handler, savedUnits } = createWorld();
      handler.execute(handler.plan(multiMove(mover(), [plain(1)]))!);
      expect(handler.plan(multiMove(savedUnits.at(-1)!, [plain(2)]))).toBeUndefined();
    });

    it("does not change the action it was given", () => {
      const { handler } = createWorld();
      const actionInput = multiMove(mover(), [plain(1), plain(2)]);
      const before = structuredClone(actionInput);
      handler.execute(handler.plan(actionInput)!);
      expect(actionInput).toEqual(before);
    });

    it.each(refused)("gives nothing and saves nothing when %s", (_reason, build) => {
      const { world } = build();
      expect(world.saves).toEqual([]);
    });
  });

  describe("being transported", () => {
    it("plans a path that ends on an ally transporter that can load the unit, holding the transporter with the other units on the path, and its transport", () => {
      const apc = transporter("apc", 2);
      const plan = createWorld([apc]).handler.plan(multiMove(mover(), [plain(1), plain(2)]));
      expect(plan?.others).toEqual([apc]);
      expect(plan?.transport).toEqual(transportOf("apc"));
    });

    it("previews the unit off the map, as moved, and the transporter's transport with the unit added to the units it holds", () => {
      const { handler } = createWorld([transporter("apc", 2)]);
      expect(handler.preview(handler.plan(multiMove(mover(), [plain(1), plain(2)]))!)).toEqual({
        name: MOVE_ACTION,
        unit: { ...mover(), position: OFF_MAP_POSITION, moved: true },
        move: move(8),
        interrupted: false,
        transport: transportOf("apc", ["mover"]),
      });
    });

    it("adds the unit after the units the transporter's transport already holds", () => {
      const { handler } = createWorld([transporter("lander", 1)], move(), [transportOf("lander", ["rider"])]);
      expect(handler.preview(handler.plan(multiMove(mover(), [plain(1)]))!).transport?.unitIds).toEqual(["rider", "mover"]);
    });

    it("is transported by nothing for a path that only passes a transporter on the way", () => {
      const { handler } = createWorld([transporter("apc", 1)]);
      expect(handler.preview(handler.plan(multiMove(mover(), [plain(1), plain(2)]))!).transport).toBeUndefined();
    });

    it("is transported by nothing when an enemy the plan holds interrupts the move before the transporter", () => {
      const world = createWorld([transporter("apc", 2)]);
      expect(world.handler.preview(planWithOthers(world, multiMove(mover(), [plain(1), plain(2)]), [enemy(1), transporter("apc", 2)])).transport).toBeUndefined();
    });

    it("is transported by nothing when an enemy the plan holds on the next square stops the unit on a transporter's square", () => {
      const world = createWorld([transporter("apc", 1)]);
      const result = world.handler.preview(planWithOthers(world, multiMove(mover(), [plain(1), plain(2)]), [transporter("apc", 1), enemy(2)]));
      expect(result.unit.position).toEqual({ x: 1, y: 0 });
      expect(result.transport).toBeUndefined();
    });

    it("saves the move, the unit, then the transporter's transport holding the unit, and gives that transport", () => {
      const { handler, saves, savedUnits, savedTransports } = createWorld([transporter("apc", 2)]);
      const result = handler.execute(handler.plan(multiMove(mover(), [plain(1), plain(2)]))!);
      expect(saves).toEqual(["move", "unit", "transport"]);
      expect(savedUnits).toEqual([{ ...mover(), position: OFF_MAP_POSITION, moved: true }]);
      expect(savedTransports).toEqual([transportOf("apc", ["mover"])]);
      expect(result.transport).toEqual(transportOf("apc", ["mover"]));
    });

    it("cannot move the unit once it is transported, even when it may move again", () => {
      const { handler, savedUnits } = createWorld([transporter("apc", 1)]);
      handler.execute(handler.plan(multiMove(mover(), [plain(1)]))!);
      expect(handler.plan(multiMove({ ...savedUnits[0], moved: false }, [plain(2)]))).toBeUndefined();
    });

    it("loads a unit that holds units itself, which stay in its transport, off the map", () => {
      const { handler, savedUnits, savedTransports } = createWorld([rider(), transporter("lander", 1)], move(), [transportOf("mover", ["rider"]), transportOf("lander")]);
      handler.execute(handler.plan(multiMove(mover({ definition: "apc", transportId: "transport-1" }), [plain(1)]))!);
      expect(savedUnits.map(({ identifier, position }) => [identifier.id, position])).toEqual([["mover", OFF_MAP_POSITION]]);
      expect(savedTransports).toEqual([transportOf("lander", ["mover"])]);
    });
  });

  describe("transported units", () => {
    it("saves only the move and the unit when the unit carries units: they stay in its transport, off the map", () => {
      const { handler, saves } = createWorld([rider()], move(), [transportOf("mover", ["rider"])]);
      handler.execute(handler.plan(multiMove(mover({ transportId: "transport-1" }), [plain(1)]))!);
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

      const result = handler.execute(handler.plan(multiMove(capturer(), [plain(1)]))!);

      expect(result.capture).toEqual(capture());
      expect(savedUnits[0].captureId).toBeUndefined();
      expect(deletedCaptures).toEqual([capture().identifier]);
      expect(calls).toEqual(["save move", "save unit", "delete capture"]);
    });

    it("is given up when the unit leaves the outpost by moving onto a transporter that loads it", () => {
      const { handler, deletedCaptures, savedUnits } = createWorld([transporter("apc", 1)], move(), [transportOf("apc")], [capture()]);
      handler.execute(handler.plan(multiMove(capturer(), [plain(1)]))!);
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
      handler.execute(handler.plan(multiMove(mover(), [plain(1)]))!);
      expect(calls).toEqual(["save move", "save unit"]);
    });

    it("is only the unit's own, in the game of the move: a capture of its id in another game is not given up", () => {
      const { handler, deletedCaptures } = createWorld([], move(), [], [capture("g2")]);
      expect(handler.execute(handler.plan(multiMove(capturer(), [plain(1)]))!).capture).toBeUndefined();
      expect(deletedCaptures).toEqual([]);
    });
  });
});
