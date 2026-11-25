import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  GameObject,
  Id,
  LoadActionInput,
  ObjectService,
  TransportDefinition,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { LOAD_ACTION, LoadActionService, OFF_MAP_POSITION } from "../load";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const unitDefinition = (name: string, transport: string | undefined = undefined): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 1000,
  visionMax: 2,
  fuelMax: 99,
  moveMax: 3,
  movement: key("movement", "foot"),
  offenses: [],
  capture: undefined,
  transport: transport === undefined ? undefined : key("transport", transport),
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

/** The transport of the transporter `unitId`, in the game `gameId`, holding the units `unitIds`. */
const transportOf = (unitId: string, unitIds: string[] = [], gameId = "g1"): TransportObject => ({
  identifier: { id: "transport-1", gameId, unitId },
  definition: key("transport", unitId),
  unitIds,
});

/**
 * A load service on a definition service that knows `definitions`, and an object service that holds `transports`, by
 * default the empty transports of the apc, the lander and the barge, which a saved transport joins or replaces. It remembers every save, in order,
 * and the units saved.
 */
function createWorld(transports: TransportObject[] = ["apc", "lander", "barge"].map((unitId) => transportOf(unitId))) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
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
      const objects = scope === "transport" ? stored : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, structuredClone(object)])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "transport") {
        unexpected(`load in the scope "${scope}"`);
      }
      return structuredClone(stored.find((held) => isSame(held.identifier, identifier as UnitReferenceId))) as O | undefined;
    },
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

  return { service: new LoadActionService(definitionService, objectService), saves, savedUnits, savedTransports };
}

const game = (id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1" });

type UnitOptions = { x?: number; playerId?: string; gameId?: string; definition?: string; transportId?: string; moved?: boolean; acted?: boolean };

const unit = (id: string, { x = 1, playerId = "p1", gameId = "g1", definition = "infantry", transportId = undefined, moved = false, acted = false }: UnitOptions = {}): UnitObject => ({
  identifier: { id, gameId },
  definition: key("unit", definition),
  position: { x, y: 1 },
  moved,
  acted,
  health: 100,
  playerId,
  movementId: "walk",
  offenseIds: [],
  transportId,
});

/** The unit that loads, as the multi-move service hands it over: on the transporter's square at (1, 1). */
const loader = (options: UnitOptions = {}) => unit("loader", options);
/** The unit that loads, once it is loaded: off the map. */
const loaded = (options: UnitOptions = {}): UnitObject => ({ ...loader(options), position: OFF_MAP_POSITION });
/** A transporter of the kind `definition` at (1, 1), its id the name of its kind, holding its transport unless said otherwise. */
const transporter = (definition: string, options: UnitOptions = {}) => unit(definition, { definition, transportId: "transport-1", ...options });

const load = (who: UnitObject, target: UnitObject): LoadActionInput => ({ definition: LOAD_ACTION, game: game(), unit: who, target });

/** The loads the load service refuses, and why. */
const refused: [reason: string, build: () => { world: ReturnType<typeof createWorld>; actionInput: LoadActionInput }][] = [
  ["the target's definition names no transport definition", () => ({ world: createWorld(), actionInput: load(loader(), unit("ally", { definition: "tank" })) })],
  ["the transport definition the transporter's definition names is not defined", () => ({ world: createWorld(), actionInput: load(loader(), transporter("wagon")) })],
  ["the transporter's transport definition does not allow the unit", () => ({ world: createWorld(), actionInput: load(loader({ definition: "tank" }), transporter("apc")) })],
  ["the transporter's transport holds the most units it can", () => ({ world: createWorld([transportOf("apc", ["rider"])]), actionInput: load(loader(), transporter("apc")) })],
  ["the transporter holds no transport", () => ({ world: createWorld(), actionInput: load(loader(), transporter("apc", { transportId: undefined })) })],
  ["the transporter's transport is not held", () => ({ world: createWorld([]), actionInput: load(loader(), transporter("apc")) })],
  ["the unit is not on the transporter's square", () => ({ world: createWorld(), actionInput: load(loader({ x: 0 }), transporter("apc")) })],
  ["the transporter is an enemy", () => ({ world: createWorld(), actionInput: load(loader(), transporter("apc", { playerId: "p2" })) })],
  ["the unit has already acted", () => ({ world: createWorld(), actionInput: load(loader({ acted: true }), transporter("apc")) })],
  ["the unit is already loaded", () => ({ world: createWorld([transportOf("apc"), transportOf("lander", ["loader"])]), actionInput: load(loader(), transporter("apc")) })],
  ["the transporter is itself loaded", () => ({ world: createWorld([transportOf("apc"), transportOf("lander", ["apc"])]), actionInput: load(loader(), transporter("apc")) })],
  ["the unit is in another game", () => ({ world: createWorld(), actionInput: load(loader({ gameId: "g2" }), transporter("apc")) })],
  ["the transporter is in another game", () => ({ world: createWorld(), actionInput: load(loader(), transporter("apc", { gameId: "g2" })) })],
  ["the transporter is not defined", () => ({ world: createWorld(), actionInput: load(loader(), transporter("ghost")) })],
];

describe("LOAD_ACTION", () => {
  it("is the action named load", () => {
    expect(LOAD_ACTION).toEqual({ scope: "action", name: "load" });
  });
});

describe("LoadActionService", () => {
  it("loads the unit into the transporter on its square, adding it to the units the transporter's transport holds, takes it off the map, and leaves the transporter as it was", () => {
    const { service } = createWorld();

    const output = service.execute(service.plan(load(loader(), transporter("apc")))!);

    expect(output).toEqual({ definition: LOAD_ACTION, unit: loaded(), target: transporter("apc"), transport: transportOf("apc", ["loader"]) });
  });

  it("gives the loaded unit its own position, not the off-map position itself", () => {
    const { service } = createWorld();
    const { unit } = service.execute(service.plan(load(loader(), transporter("apc")))!);
    expect(unit.position).toEqual(OFF_MAP_POSITION);
    expect(unit.position).not.toBe(OFF_MAP_POSITION);
  });

  it("plans the load with the unit, the transporter and its transport, and saves nothing", () => {
    const { service, saves } = createWorld();
    expect(service.plan(load(loader(), transporter("apc")))).toEqual({ definition: LOAD_ACTION, unit: loader(), target: transporter("apc"), transport: transportOf("apc") });
    expect(saves).toEqual([]);
  });

  it("loads into a transporter whose transport holds fewer units than the most its transport definition allows, after the units it holds", () => {
    const { service } = createWorld([transportOf("lander", ["rider"])]);
    expect(service.execute(service.plan(load(loader(), transporter("lander")))!).transport.unitIds).toEqual(["rider", "loader"]);
  });

  it("follows the transport definition the transporter's definition names, not one named after the transporter", () => {
    const { service } = createWorld();
    expect(service.plan(load(loader({ definition: "tank" }), transporter("barge")))).toBeDefined();
  });

  it("loads a unit whether or not it has moved", () => {
    const { service } = createWorld();
    expect(service.plan(load(loader({ moved: true }), transporter("apc")))).toBeDefined();
  });

  it("loads a unit that transports units itself, which do not count against the transporter", () => {
    const { service } = createWorld([transportOf("lander"), transportOf("loader", ["rider", "other"])]);
    expect(service.plan(load(loader({ definition: "tank", transportId: "transport-1" }), transporter("lander")))).toBeDefined();
  });

  it("looks for the transports holding the unit and the transporter in their game alone", () => {
    const { service } = createWorld([transportOf("apc"), transportOf("lander", ["loader", "apc"], "g2")]);
    expect(service.plan(load(loader(), transporter("apc")))).toBeDefined();
  });

  it("saves the unit off the map, then the transporter's transport, and nothing else: its movement is left to the multi-move service", () => {
    const { service, saves, savedUnits, savedTransports } = createWorld();
    service.execute(service.plan(load(loader(), transporter("apc")))!);
    expect(saves).toEqual(["unit", "transport"]);
    expect(savedUnits).toEqual([loaded()]);
    expect(savedTransports).toEqual([transportOf("apc", ["loader"])]);
  });

  it("previews what executing gives, and saves nothing", () => {
    const { service, saves } = createWorld();

    expect(service.preview(service.plan(load(loader(), transporter("apc")))!)).toEqual({ unit: loaded(), target: transporter("apc"), transport: transportOf("apc", ["loader"]) });
    expect(saves).toEqual([]);
  });

  it("cannot load the unit again, nor into any other transporter, once it is loaded", () => {
    const { service } = createWorld();
    service.execute(service.plan(load(loader(), transporter("lander")))!);
    expect(service.plan(load(loader(), transporter("apc")))).toBeUndefined();
  });

  it("fills the transporter: no other unit can load into it once the transport it saved holds the most it can", () => {
    const { service } = createWorld();
    const second = unit("second");
    expect(service.plan(load(second, transporter("apc")))).toBeDefined();

    service.execute(service.plan(load(loader(), transporter("apc")))!);

    expect(service.plan(load(second, transporter("apc")))).toBeUndefined();
  });

  it.each(refused)("refuses when %s, and saves nothing", (_reason, build) => {
    const { world, actionInput } = build();

    expect(world.service.plan(actionInput)).toBeUndefined();
    expect(world.saves).toEqual([]);
  });

  it("changes nothing it was given", () => {
    const { service } = createWorld();
    const actionInput = load(loader(), transporter("apc"));
    const before = JSON.stringify(actionInput);

    service.execute(service.plan(actionInput)!);

    expect(JSON.stringify(actionInput)).toBe(before);
  });
});
