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
  LoadActionInput,
  PlayerObject,
  TransportDefinition,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { LOAD_ACTION, LoadActionHandlerImpl, OFF_MAP_POSITION } from "../load";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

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

const transportDefinition = (name: string, maxUnits: number, allowed: string[]): TransportDefinition => ({
  definition: key("transport", name),
  maxUnits,
  allowed: allowed.map((unit) => ({ unit: key("unit", unit) })),
});

const definitions: Definition[] = [
  unitDefinition("infantry"),
  unitDefinition("tank"),
  unitDefinition("apc", "apc"),
  unitDefinition("lander", "lander"),
  unitDefinition("barge", "lander"), // names the transport definition of another unit, and has none of its own
  unitDefinition("wagon", "ghost"), // names a transport definition that is not defined
  transportDefinition("apc", 1, ["infantry"]),
  transportDefinition("lander", 2, ["infantry", "tank"]),
];

/** The players of the game: p1, whose turn it is, and p2. */
const players: PlayerObject[] = [
  { identifier: { id: "p1", gameId: "g1" }, definition: key("player", "orange-star"), order: 0, funds: 0, defeated: false },
  { identifier: { id: "p2", gameId: "g1" }, definition: key("player", "blue-moon"), order: 1, funds: 0, defeated: false },
];

/** The transport of the transporter `unitId`, in the game `gameId`, holding the units `unitIds`. */
const transportOf = (unitId: string, unitIds: string[] = [], gameId = "g1"): TransportObject => ({
  identifier: { id: "transport-1", gameId, unitId },
  definition: key("transport", unitId),
  unitIds,
});

/**
 * A load handler on a definition service that knows `definitions`, and an object service that holds the `players` and `transports`, by
 * default the empty transports of the apc, the lander and the barge, which a saved transport joins or replaces. It remembers every save, in order,
 * and the units saved.
 */
function createWorld(transports: TransportObject[] = ["apc", "lander", "barge"].map((unitId) => transportOf(unitId))) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };

  const stored = [...transports];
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
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "transport" ? stored : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, structuredClone(object)])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "transport") {
        unexpected(`load in the scope "${scope}"`);
      }
      return structuredClone(stored.find((held) => isSame(held.identifier, identifier as UnitReferenceId))) as O | undefined;
    },
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      if (scope === "unit") {
        savedUnits.push(object as unknown as UnitObject);
        return object.identifier;
      }
      if (scope !== "transport") {
        unexpected(`save in the scope "${scope}"`);
      }
      const transport = object as unknown as TransportObject;
      savedTransports.push(transport);
      const index = stored.findIndex(({ identifier }) => isSame(identifier, transport.identifier));
      stored.splice(index < 0 ? stored.length : index, 1, transport);
      return object.identifier;
    },
  };

  return { handler: new LoadActionHandlerImpl(objectService, definitionService), saves, savedUnits, savedTransports };
}

const game = (playerTurn = 0): GameObject => ({ identifier: { id: "g1" }, definition: key("game", "2-player"), turn: 0, playerTurn, mapId: "m1", winId: undefined });

type UnitOptions = { x?: number; playerId?: string; gameId?: string; definition?: string; transportId?: string; moved?: boolean; acted?: boolean };

const unit = (id: string, { x = 1, playerId = "p1", gameId = "g1", definition = "infantry", transportId = undefined, moved = false, acted = false }: UnitOptions = {}): UnitObject => ({
captureId: undefined,
supplyId: undefined,
stealthId: undefined,
  identifier: { id, gameId },
  definition: key("unit", definition),
  position: { x, y: 1 },
  moved,
  acted,
  health: 100,
  playerId,
  moveId: "walk",
  attackIds: [],
  transportId,
});

/** The unit to load, as the move before the load leaves it: on the transporter's square at (1, 1). */
const passenger = (options: UnitOptions = {}) => unit("passenger", options);
/** The unit to load, once it is transported: off the map, as acted. */
const transported = (options: UnitOptions = {}): UnitObject => ({ ...passenger(options), position: OFF_MAP_POSITION, acted: true });
/** A transporter of the kind `definition` at (1, 1), its id the name of its kind, holding its transport unless said otherwise. */
const transporter = (definition: string, options: UnitOptions = {}) => unit(definition, { definition, transportId: "transport-1", ...options });

/** The load of `who` into `target` on the turn of the player of the order `playerTurn`. */
const loadIn = (who: UnitObject, target: UnitObject, playerTurn = 0): LoadActionInput => ({ name: LOAD_ACTION, game: game(playerTurn), unit: who, target });

/** The loads the load handler refuses, and why. */
const refused: [reason: string, build: () => { world: ReturnType<typeof createWorld>; actionInput: LoadActionInput }][] = [
  ["the target's definition names no transport definition", () => ({ world: createWorld(), actionInput: loadIn(passenger(), unit("ally", { definition: "tank" })) })],
  ["the transport definition the transporter's definition names is not defined", () => ({ world: createWorld(), actionInput: loadIn(passenger(), transporter("wagon")) })],
  ["the transporter's transport definition does not allow the unit", () => ({ world: createWorld(), actionInput: loadIn(passenger({ definition: "tank" }), transporter("apc")) })],
  ["the transporter's transport holds the most units it can", () => ({ world: createWorld([transportOf("apc", ["rider"])]), actionInput: loadIn(passenger(), transporter("apc")) })],
  ["the transporter holds no transport", () => ({ world: createWorld(), actionInput: loadIn(passenger(), transporter("apc", { transportId: undefined })) })],
  ["the transporter's transport is not held", () => ({ world: createWorld([]), actionInput: loadIn(passenger(), transporter("apc")) })],
  ["the unit is not on the transporter's square", () => ({ world: createWorld(), actionInput: loadIn(passenger({ x: 0 }), transporter("apc")) })],
  ["the transporter is an enemy", () => ({ world: createWorld(), actionInput: loadIn(passenger(), transporter("apc", { playerId: "p2" })) })],
  ["the unit has already acted", () => ({ world: createWorld(), actionInput: loadIn(passenger({ acted: true }), transporter("apc")) })],
  ["the unit is already transported", () => ({ world: createWorld([transportOf("apc"), transportOf("lander", ["passenger"])]), actionInput: loadIn(passenger(), transporter("apc")) })],
  ["the transporter is itself transported", () => ({ world: createWorld([transportOf("apc"), transportOf("lander", ["apc"])]), actionInput: loadIn(passenger(), transporter("apc")) })],
  ["the unit is in another game", () => ({ world: createWorld(), actionInput: loadIn(passenger({ gameId: "g2" }), transporter("apc")) })],
  ["the transporter is in another game", () => ({ world: createWorld(), actionInput: loadIn(passenger(), transporter("apc", { gameId: "g2" })) })],
  ["the transporter is not defined", () => ({ world: createWorld(), actionInput: loadIn(passenger(), transporter("ghost")) })],
  ["it is not the turn of the unit's player", () => ({ world: createWorld(), actionInput: loadIn(passenger(), transporter("apc"), 1) })],
  ["no player has the order of the turn", () => ({ world: createWorld(), actionInput: loadIn(passenger(), transporter("apc"), 2) })],
];

describe("LOAD_ACTION", () => {
  it("is the action named load", () => {
    expect(LOAD_ACTION).toBe("load");
  });
});

describe("LoadActionHandlerImpl", () => {
  it("loads the unit into the transporter on its square, adding it to the units the transporter's transport holds, takes it off the map as acted, and leaves the transporter as it was", () => {
    const { handler } = createWorld();

    const result = executePlan(handler, handler.plan(loadIn(passenger(), transporter("apc")))!);

    expect(result).toEqual({ name: LOAD_ACTION, unit: transported(), target: transporter("apc"), transport: transportOf("apc", ["passenger"]) });
  });

  it("gives the transported unit its own position, not the off-map position itself", () => {
    const { handler } = createWorld();
    const { unit } = executePlan(handler, handler.plan(loadIn(passenger(), transporter("apc")))!);
    expect(unit.position).toEqual(OFF_MAP_POSITION);
    expect(unit.position).not.toBe(OFF_MAP_POSITION);
  });

  it("plans the load with the unit, the transporter and its transport, and saves nothing", () => {
    const { handler, saves } = createWorld();
    expect(handler.plan(loadIn(passenger(), transporter("apc")))).toEqual({ name: LOAD_ACTION, unit: passenger(), target: transporter("apc"), transport: transportOf("apc") });
    expect(saves).toEqual([]);
  });

  it("loads into a transporter whose transport holds fewer units than the most its transport definition allows, after the units it holds", () => {
    const { handler } = createWorld([transportOf("lander", ["rider"])]);
    expect(executePlan(handler, handler.plan(loadIn(passenger(), transporter("lander")))!).transport.unitIds).toEqual(["rider", "passenger"]);
  });

  it("follows the transport definition the transporter's definition names, not one named after the transporter", () => {
    const { handler } = createWorld();
    expect(handler.plan(loadIn(passenger({ definition: "tank" }), transporter("barge")))).toBeDefined();
  });

  it("loads a unit whether or not it has moved, and keeps it as moved or not", () => {
    const { handler } = createWorld();
    expect(executePlan(handler, handler.plan(loadIn(passenger({ moved: true }), transporter("apc")))!).unit).toEqual(transported({ moved: true }));
  });

  it("loads into a transporter whether or not it has acted", () => {
    const { handler } = createWorld();
    expect(handler.plan(loadIn(passenger(), transporter("apc", { acted: true })))).toBeDefined();
  });

  it("loads a unit that holds units itself, which do not count against the transporter", () => {
    const { handler } = createWorld([transportOf("lander"), transportOf("passenger", ["rider", "other"])]);
    expect(handler.plan(loadIn(passenger({ definition: "tank", transportId: "transport-1" }), transporter("lander")))).toBeDefined();
  });

  it("looks for the transports holding the unit and the transporter in their game alone", () => {
    const { handler } = createWorld([transportOf("apc"), transportOf("lander", ["passenger", "apc"], "g2")]);
    expect(handler.plan(loadIn(passenger(), transporter("apc")))).toBeDefined();
  });

  it("saves the unit off the map, then the transporter's transport, and nothing else: its move is left to the move before the load", () => {
    const { handler, saves, savedUnits, savedTransports } = createWorld();
    executePlan(handler, handler.plan(loadIn(passenger(), transporter("apc")))!);
    expect(saves).toEqual(["unit", "transport"]);
    expect(savedUnits).toEqual([transported()]);
    expect(savedTransports).toEqual([transportOf("apc", ["passenger"])]);
  });

  it("previews what executing gives, and saves nothing", () => {
    const { handler, saves } = createWorld();

    expect(handler.preview(handler.plan(loadIn(passenger(), transporter("apc")))!)).toEqual({ name: LOAD_ACTION, unit: transported(), target: transporter("apc"), transport: transportOf("apc", ["passenger"]) });
    expect(saves).toEqual([]);
  });

  it("cannot load the unit again, nor into any other transporter, once it is transported", () => {
    const { handler } = createWorld();
    executePlan(handler, handler.plan(loadIn(passenger(), transporter("lander")))!);
    expect(handler.plan(loadIn(passenger(), transporter("apc")))).toBeUndefined();
  });

  it("fills the transporter: no other unit can be loaded into it once the transport it saved holds the most it can", () => {
    const { handler } = createWorld();
    const second = unit("second");
    expect(handler.plan(loadIn(second, transporter("apc")))).toBeDefined();

    executePlan(handler, handler.plan(loadIn(passenger(), transporter("apc")))!);

    expect(handler.plan(loadIn(second, transporter("apc")))).toBeUndefined();
  });

  it.each(refused)("refuses when %s, and saves nothing", (_reason, build) => {
    const { world, actionInput } = build();

    expect(world.handler.plan(actionInput)).toBeUndefined();
    expect(world.saves).toEqual([]);
  });

  it("changes nothing it was given", () => {
    const { handler } = createWorld();
    const actionInput = loadIn(passenger(), transporter("apc"));
    const before = JSON.stringify(actionInput);

    executePlan(handler, handler.plan(actionInput)!);

    expect(JSON.stringify(actionInput)).toBe(before);
  });
});
