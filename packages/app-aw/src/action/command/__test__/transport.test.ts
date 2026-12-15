import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  Id,
  ObjectService,
} from "@tac-tics/api";
import type {
  GameObject,
  MoveDefinition,
  MoveObject,
  PlayerObject,
  TerrainObject,
  TransportActionInput,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { OFF_MAP_POSITION } from "../load";
import { TRANSPORT_ACTION, TransportActionHandlerImpl } from "../transport";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const foot: MoveDefinition = {
  definition: key("move", "foot"),
  destroyedWithoutFuel: false,
  cost: [{ terrain: key("terrain", "plain"), cost: 1 }, { terrain: key("terrain", "woods"), cost: 2 }],
};

const unitDefinition = (name: string, transport: string | undefined = undefined): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 1000,
  fuelMax: 99,
  fuelDaily: 0,
  moveMax: 3,
  move: key("move", "foot"),
  ignoreDefense: false,
  attacks: [],
  capture: undefined,
  transport: transport === undefined ? undefined : key("transport", transport),
  supply: undefined,
  stealth: undefined,
});

const definitions: Definition[] = [foot, unitDefinition("apc", "apc"), unitDefinition("lander", "lander"), unitDefinition("tank")];

/** The move of the unit `unitId`, of the move definition `walks`. */
const move = (unitId: string, walks = "foot"): MoveObject => ({
  identifier: { id: "walk", gameId: "g1", unitId },
  definition: key("move", walks),
  fuel: 10,
});

/** The transport of the transporter `unitId`, holding the units `unitIds`. */
const transportOf = (unitId: string, unitIds: string[] = []): TransportObject => ({
  identifier: { id: "transport-1", gameId: "g1", unitId },
  definition: key("transport", unitId),
  unitIds,
});

/** The players of the game: p1, whose turn it is, and p2. */
const players: PlayerObject[] = [
  { identifier: { id: "p1", gameId: "g1" }, definition: key("player", "orange-star"), order: 0, funds: 0, defeated: false },
  { identifier: { id: "p2", gameId: "g1" }, definition: key("player", "blue-moon"), order: 1, funds: 0, defeated: false },
];

/**
 * A transport handler on a definition service that knows `definitions`, and an object service that holds the `players`, `units` and
 * `transports`, by default the apc's transport holding the rider, which a saved unit or transport joins or replaces, and
 * the `moves` of the units. It remembers every save, in order.
 */
function createWorld(units: UnitObject[] = [], transports: TransportObject[] = [transportOf("apc", ["rider"])], moves: MoveObject[] = units.map(({ identifier }) => move(identifier.id))) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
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
  const savedTransports: TransportObject[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const isSame = (a: UnitReferenceId, b: UnitReferenceId) => a.id === b.id && a.gameId === b.gameId && a.unitId === b.unitId;
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "unit" ? stored : scope === "transport" ? storedTransports : scope === "player" ? players : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, structuredClone(object)])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      const objects: BaseObject<UnitReferenceId>[] = scope === "move" ? moves : scope === "transport" ? storedTransports : unexpected(`load in the scope "${scope}"`);
      return structuredClone(objects.find((loaded) => isSame(loaded.identifier, identifier as UnitReferenceId))) as O | undefined;
    },
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      if (scope === "transport") {
        const loaded = object as unknown as TransportObject;
        savedTransports.push(loaded);
        const index = storedTransports.findIndex(({ identifier }) => isSame(identifier, loaded.identifier));
        storedTransports.splice(index < 0 ? storedTransports.length : index, 1, loaded);
        return object.identifier;
      }
      if (scope !== "unit") {
        unexpected(`save in the scope "${scope}"`);
      }
      const unit = object as unknown as UnitObject;
      savedUnits.push(unit);
      const index = stored.findIndex(({ identifier }) => identifier.id === unit.identifier.id && identifier.gameId === unit.identifier.gameId);
      stored.splice(index < 0 ? stored.length : index, 1, unit);
      return object.identifier;
    },
  };

  return { handler: new TransportActionHandlerImpl(objectService, definitionService), saves, savedUnits, savedTransports };
}

const game = (id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1", winId: undefined });

type UnitOptions = { x?: number; y?: number; playerId?: string; gameId?: string; transportId?: string; moved?: boolean; acted?: boolean };

const unit = (id: string, definition: string, { x = 1, y = 1, playerId = "p1", gameId = "g1", transportId = undefined, moved = false, acted = false }: UnitOptions = {}): UnitObject => ({
captureId: undefined,
supplyId: undefined,
stealthId: undefined,
  identifier: { id, gameId },
  definition: key("unit", definition),
  position: { x, y },
  moved,
  acted,
  health: 100,
  playerId,
  moveId: "walk",
  attackIds: [],
  transportId,
});

/** The transporter, at (1, 1), holding its transport. */
const apc = (options: UnitOptions = {}) => unit("apc", "apc", { transportId: "transport-1", ...options });
/** A unit the transporter holds, off the map. */
const rider = (options: UnitOptions = {}) => unit("rider", "infantry", { ...OFF_MAP_POSITION, ...options });

const terrain = (name: string, x: number, y = 1, mapId = "m1"): TerrainObject => ({
  identifier: { id: `${name}-${x}-${y}`, mapId },
  definition: key("terrain", name),
  position: { x, y },
});

const transport = (unit: UnitObject, target: UnitObject, to: TerrainObject): TransportActionInput => ({ name: TRANSPORT_ACTION, game: game(), unit, target, terrain: to });

/** The unloads the transport handler refuses, and why. */
const refused: [reason: string, build: () => { world: ReturnType<typeof createWorld>; actionInput: TransportActionInput }][] = [
  ["the unit is not in the transporter's transport", () => ({ world: createWorld([apc(), rider({ x: 0 })], [transportOf("apc")]), actionInput: transport(apc(), rider({ x: 0 }), terrain("plain", 2)) })],
  ["the unit is in another transporter's transport", () => ({ world: createWorld([apc(), rider(), unit("lander", "lander", { transportId: "transport-1" })], [transportOf("apc"), transportOf("lander", ["rider"])]), actionInput: transport(apc(), rider(), terrain("plain", 2)) })],
  ["the transporter holds no transport", () => ({ world: createWorld([apc({ transportId: undefined }), rider()]), actionInput: transport(apc({ transportId: undefined }), rider(), terrain("plain", 2)) })],
  ["the transporter's transport is not held", () => ({ world: createWorld([apc(), rider()], []), actionInput: transport(apc(), rider(), terrain("plain", 2)) })],
  ["the terrain is not next to the transporter", () => ({ world: createWorld([apc(), rider()]), actionInput: transport(apc(), rider(), terrain("plain", 3)) })],
  ["the terrain is the transporter's own square", () => ({ world: createWorld([apc(), rider()]), actionInput: transport(apc(), rider(), terrain("plain", 1)) })],
  ["the unit's move cannot enter the terrain", () => ({ world: createWorld([apc(), rider()]), actionInput: transport(apc(), rider(), terrain("sea", 2)) })],
  ["an ally is on the terrain", () => ({ world: createWorld([apc(), rider(), unit("ally", "tank", { x: 2 })]), actionInput: transport(apc(), rider(), terrain("plain", 2)) })],
  ["an enemy is on the terrain", () => ({ world: createWorld([apc(), rider(), unit("enemy", "tank", { x: 2, playerId: "p2" })]), actionInput: transport(apc(), rider(), terrain("plain", 2)) })],
  ["the transporter's definition names no transport definition", () => ({ world: createWorld([unit("truck", "tank", { transportId: "transport-1" }), rider()], [transportOf("truck", ["rider"])]), actionInput: transport(unit("truck", "tank", { transportId: "transport-1" }), rider(), terrain("plain", 2)) })],
  ["the transporter is not defined", () => ({ world: createWorld([unit("ghost", "ghost", { transportId: "transport-1" }), rider()], [transportOf("ghost", ["rider"])]), actionInput: transport(unit("ghost", "ghost", { transportId: "transport-1" }), rider(), terrain("plain", 2)) })],
  ["the transporter has already acted", () => ({ world: createWorld([apc({ acted: true }), rider()]), actionInput: transport(apc({ acted: true }), rider(), terrain("plain", 2)) })],
  ["the transporter is itself transported", () => ({ world: createWorld([unit("lander", "lander", { transportId: "transport-1" }), apc(), rider()], [transportOf("lander", ["apc"]), transportOf("apc", ["rider"])]), actionInput: transport(apc(), rider(), terrain("plain", 2)) })],
  ["the transporter is in another game", () => ({ world: createWorld([apc(), rider()]), actionInput: transport(apc({ gameId: "g2" }), rider(), terrain("plain", 2)) })],
  ["the unit is in another game", () => ({ world: createWorld([apc(), rider()]), actionInput: transport(apc(), rider({ gameId: "g2" }), terrain("plain", 2)) })],
  ["the terrain is on the map of another game", () => ({ world: createWorld([apc(), rider()]), actionInput: transport(apc(), rider(), terrain("plain", 2, 1, "m2")) })],
  ["the unit's move is not held", () => ({ world: createWorld([apc(), rider()], undefined, []), actionInput: transport(apc(), rider(), terrain("plain", 2)) })],
  ["the unit's move is not defined", () => ({ world: createWorld([apc(), rider()], undefined, [move("rider", "ghost")]), actionInput: transport(apc(), rider(), terrain("plain", 2)) })],
  ["it is not the turn of the transporter's player", () => ({ world: createWorld([apc(), rider()]), actionInput: { ...transport(apc(), rider(), terrain("plain", 2)), game: { ...game(), playerTurn: 1 } } })],
];

describe("TRANSPORT_ACTION", () => {
  it("is the action named transport", () => {
    expect(TRANSPORT_ACTION).toBe("transport");
  });
});

describe("TransportActionHandlerImpl", () => {
  it("puts the unit on the terrain, as moved and acted, no longer in the transporter's transport, and marks the transporter as acted", () => {
    const { handler } = createWorld([apc(), rider()]);

    const result = executePlan(handler, handler.plan(transport(apc(), rider(), terrain("plain", 2)))!);

    expect(result).toEqual({ name: TRANSPORT_ACTION, unit: apc({ acted: true }), target: rider({ x: 2, y: 1, moved: true, acted: true }), transport: transportOf("apc") });
  });

  it.each([[2, 1], [0, 1], [1, 2], [1, 0]])("unloads onto the terrain at (%i, %i), next to the transporter at (1, 1)", (x, y) => {
    const { handler } = createWorld([apc(), rider()]);
    expect(handler.plan(transport(apc(), rider(), terrain("plain", x, y)))).toBeDefined();
  });

  it("measures from the transporter, not from where the unit was left", () => {
    const { handler } = createWorld([apc({ x: 5 }), rider()]);
    expect(handler.plan(transport(apc({ x: 5 }), rider(), terrain("plain", 6)))).toBeDefined();
    expect(handler.plan(transport(apc({ x: 5 }), rider(), terrain("plain", 2)))).toBeUndefined();
  });

  it("unloads onto terrain that costs more than the unit has fuel left: unloading spends no fuel", () => {
    const { handler, saves } = createWorld([apc(), rider()], undefined, [{ ...move("rider"), fuel: 0 }]);
    executePlan(handler, handler.plan(transport(apc(), rider(), terrain("woods", 2)))!);
    expect(saves).not.toContain("move");
  });

  it("unloads onto a square whatever the units another transporter holds, which are off the map", () => {
    const { handler } = createWorld([apc(), rider(), unit("stowaway", "infantry", OFF_MAP_POSITION), unit("lander", "lander", { x: 5, transportId: "transport-1" })], [transportOf("apc", ["rider"]), transportOf("lander", ["stowaway"])]);
    expect(handler.plan(transport(apc(), rider(), terrain("plain", 2)))).toBeDefined();
  });

  it("lets the transporter move before it unloads", () => {
    const { handler } = createWorld([apc({ moved: true }), rider()]);
    expect(handler.plan(transport(apc({ moved: true }), rider(), terrain("plain", 2)))).toBeDefined();
  });

  it("unloads onto the square the transporter is saved on, when it is given where a move not yet saved leaves it", () => {
    const { handler } = createWorld([apc(), rider()]);
    expect(handler.plan(transport(apc({ x: 2, moved: true }), rider(), terrain("plain", 1)))).toBeDefined();
  });

  it("unloads a unit that has neither moved nor acted this turn as moved and acted all the same", () => {
    const { handler, savedUnits } = createWorld([apc(), rider()]);
    executePlan(handler, handler.plan(transport(apc(), rider(), terrain("plain", 2)))!);
    expect(savedUnits.at(-1)).toMatchObject({ moved: true, acted: true });
  });

  it("keeps the other units of the transporter in its transport, in order", () => {
    const { handler } = createWorld([apc(), rider()], [transportOf("apc", ["first", "rider", "last"])]);
    expect(handler.preview(handler.plan(transport(apc(), rider(), terrain("plain", 2)))!).transport.unitIds).toEqual(["first", "last"]);
  });

  it("does not let the transporter unload again once it has acted", () => {
    const second = unit("second", "infantry");
    const { handler, savedUnits } = createWorld([apc(), rider(), second], [transportOf("apc", ["rider", "second"])]);

    executePlan(handler, handler.plan(transport(apc(), rider(), terrain("plain", 2)))!);

    expect(handler.plan(transport(savedUnits[0], second, terrain("plain", 0)))).toBeUndefined();
  });

  it("saves the transporter, the unit, then the transporter's transport, and no move", () => {
    const { handler, saves, savedUnits, savedTransports } = createWorld([apc(), rider()]);
    executePlan(handler, handler.plan(transport(apc(), rider(), terrain("plain", 2)))!);
    expect(saves).toEqual(["unit", "unit", "transport"]);
    expect(savedUnits.map(({ identifier }) => identifier.id)).toEqual(["apc", "rider"]);
    expect(savedTransports).toEqual([transportOf("apc")]);
  });

  it("unloads a transporter along with the units its transport holds, which stay transported in it, off the map", () => {
    const lander = unit("lander", "lander", { transportId: "transport-1" });
    const { handler, savedUnits, savedTransports } = createWorld([lander, apc(OFF_MAP_POSITION), unit("inner", "infantry", OFF_MAP_POSITION)], [transportOf("lander", ["apc"]), transportOf("apc", ["inner"])]);

    executePlan(handler, handler.plan(transport(lander, apc(OFF_MAP_POSITION), terrain("plain", 2)))!);

    expect(savedUnits.map(({ identifier, position }) => [identifier.id, position])).toEqual([["lander", { x: 1, y: 1 }], ["apc", { x: 2, y: 1 }]]);
    expect(savedTransports).toEqual([transportOf("lander")]);
  });

  it("gives the unit its own position, not the terrain's", () => {
    const { handler, savedUnits } = createWorld([apc(), rider()]);
    const next = terrain("plain", 2);
    executePlan(handler, handler.plan(transport(apc(), rider(), next))!);
    expect(savedUnits[1].position).not.toBe(next.position);
    expect(savedUnits[1].position).toEqual(next.position);
  });

  it("previews the transporter and the unit executing saves, and saves nothing", () => {
    const { handler, saves } = createWorld([apc(), rider()]);

    expect(handler.preview(handler.plan(transport(apc(), rider(), terrain("plain", 2)))!)).toEqual({
      name: TRANSPORT_ACTION,
      unit: apc({ acted: true }),
      target: rider({ x: 2, y: 1, moved: true, acted: true }),
      transport: transportOf("apc"),
    });
    expect(saves).toEqual([]);
  });

  it.each(refused)("refuses when %s, and saves nothing", (_reason, build) => {
    const { world, actionInput } = build();

    expect(world.handler.plan(actionInput)).toBeUndefined();
    expect(world.saves).toEqual([]);
  });

  it("changes nothing it was given", () => {
    const { handler } = createWorld([apc(), rider()]);
    const actionInput = transport(apc(), rider(), terrain("plain", 2));
    const before = JSON.stringify(actionInput);

    executePlan(handler, handler.plan(actionInput)!);

    expect(JSON.stringify(actionInput)).toBe(before);
  });
});
