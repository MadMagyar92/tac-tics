import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  Id,
  ObjectService,
} from "@tac-tics/api";
import type {
  CaptureActionInput,
  CaptureDefinition,
  CaptureObject,
  GameObject,
  OutpostObject,
  PlayerObject,
  TeamObject,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { CAPTURE_ACTION, CaptureActionHandler } from "../capture";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const unitDefinition = (name: string, capture: string | undefined = undefined): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 1000,
  fuelMax: 99,
  fuelDaily: 0,
  moveMax: 3,
  move: key("move", "foot"),
  ignoreDefense: false,
  attacks: [],
  capture: capture === undefined ? undefined : key("capture", capture),
  transport: undefined,
  supply: undefined,
  stealth: undefined,
});

const captureDefinition = (name: string, outposts: string[]): CaptureDefinition => ({
  definition: key("capture", name),
  allowed: outposts.map((outpost) => ({ outpost: key("outpost", outpost) })),
});

const definitions: Definition[] = [
  unitDefinition("infantry", "infantry"),
  unitDefinition("tank"),
  unitDefinition("scout", "infantry"), // names the capture definition of another unit, and has none of its own
  unitDefinition("rogue", "ghost"), // names a capture definition that is not defined
  captureDefinition("infantry", ["city"]),
];

const captureKey = ({ id, gameId, unitId }: UnitReferenceId) => `${gameId}:${unitId}:${id}`;

/** The players of the game: p1, whose turn it is, and p2. */
const players: PlayerObject[] = [
  { identifier: { id: "p1", gameId: "g1" }, definition: key("player", "orange-star"), order: 0, funds: 0, defeated: false },
  { identifier: { id: "p2", gameId: "g1" }, definition: key("player", "blue-moon"), order: 1, funds: 0, defeated: false },
];

/**
 * A capture handler on a definition service that knows `definitions`, and an object service that holds the `players`, `transports`, `captures` and `teams`, none by default.
 * It remembers every save and delete, in order, and a saved capture is held from then on, so a later capture goes on with it.
 */
function createWorld(transports: TransportObject[] = [], captures: CaptureObject[] = [], teams: TeamObject[] = []) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };

  const held = new Map(captures.map((capture) => [captureKey(capture.identifier), capture]));
  /** Every save and delete, as "save unit", "delete capture" and so on, in order. */
  const calls: string[] = [];
  const loaded: UnitReferenceId[] = [];
  const savedOutposts: OutpostObject[] = [];
  const savedUnits: UnitObject[] = [];
  const savedCaptures: CaptureObject[] = [];
  const deletedCaptures: UnitReferenceId[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "transport" ? transports : scope === "player" ? players : scope === "team" ? teams : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "capture") {
        return unexpected(`load in the scope "${scope}"`);
      }
      loaded.push(identifier as UnitReferenceId);
      const capture = held.get(captureKey(identifier as UnitReferenceId));
      return capture && (structuredClone(capture) as unknown as O);
    },
    saveAll: () => unexpected("saveAll"),
    delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "capture") {
        return unexpected(`delete in the scope "${scope}"`);
      }
      calls.push("delete capture");
      deletedCaptures.push(identifier as UnitReferenceId);
      const capture = held.get(captureKey(identifier as UnitReferenceId));
      held.delete(captureKey(identifier as UnitReferenceId));
      return capture as unknown as O | undefined;
    },
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      calls.push(`save ${scope}`);
      if (scope === "outpost") {
        savedOutposts.push(object as unknown as OutpostObject);
      } else if (scope === "unit") {
        savedUnits.push(object as unknown as UnitObject);
      } else if (scope === "capture") {
        const capture = object as unknown as CaptureObject;
        savedCaptures.push(capture);
        held.set(captureKey(capture.identifier), capture);
      } else {
        unexpected(`save in the scope "${scope}"`);
      }
      return object.identifier;
    },
  };

  return { handler: new CaptureActionHandler(objectService, definitionService), calls, loaded, savedOutposts, savedUnits, savedCaptures, deletedCaptures };
}

const game = (id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1", winId: undefined });

type UnitOptions = { x?: number; health?: number; acted?: boolean; gameId?: string; definition?: string; captureId?: string };

const capturer = ({ x = 1, health = 100, acted = false, gameId = "g1", definition = "infantry", captureId = undefined }: UnitOptions = {}): UnitObject => ({
  identifier: { id: "capturer", gameId },
  definition: key("unit", definition),
  position: { x, y: 1 },
  moved: true,
  acted,
  health,
  playerId: "p1",
  moveId: "move-1",
  attackIds: [],
  transportId: undefined,
  captureId,
  supplyId: undefined,
  stealthId: undefined,
});

type OutpostOptions = { playerId?: string; gameId?: string; definition?: string };

const city = ({ playerId = undefined, gameId = "g1", definition = "city" }: OutpostOptions = {}): OutpostObject => ({
  identifier: { id: "city", gameId },
  definition: key("outpost", definition),
  position: { x: 1, y: 1 },
  playerId,
  deployId: undefined,
});

/** The capture of the outpost under the capturer, with `health` left of the 20 it starts with. */
const captureOf = (health: number): CaptureObject => ({
  identifier: { id: "capture-1", gameId: "g1", unitId: "capturer" },
  definition: key("capture", "infantry"),
  health,
});

const capture = (unit: UnitObject, target: OutpostObject): CaptureActionInput => ({ name: CAPTURE_ACTION, game: game(), unit, target });

/** The transport of a transporter in the game `gameId`, holding the units `unitIds`. */
const transportOf = (gameId: string, ...unitIds: string[]): TransportObject => ({
  identifier: { id: "transport-1", gameId, unitId: "transporter" },
  definition: key("transport", "apc"),
  unitIds,
});

/** The captures the capture handler refuses, and why. */
const refused: [reason: string, actionInput: CaptureActionInput][] = [
  ["the unit's definition names no capture definition", capture(capturer({ definition: "tank" }), city())],
  ["the capture definition the unit's definition names is not defined", capture(capturer({ definition: "rogue" }), city())],
  ["the unit's capture definition does not allow the outpost", capture(capturer(), city({ definition: "airport" }))],
  ["the unit is not on the outpost", capture(capturer({ x: 2 }), city())],
  ["the unit's player already holds the outpost", capture(capturer(), city({ playerId: "p1" }))],
  ["the unit has already acted", capture(capturer({ acted: true }), city())],
  ["the unit is in another game", capture(capturer({ gameId: "g2" }), city())],
  ["the outpost is in another game", capture(capturer(), city({ gameId: "g2" }))],
  ["the unit is not defined", capture(capturer({ definition: "ghost" }), city())],
  ["the capture the unit names is not held", capture(capturer({ captureId: "capture-9" }), city())],
  ["it is not the turn of the unit's player", { ...capture(capturer(), city()), game: { ...game(), playerTurn: 1 } }],
  ["no player has the order of the turn", { ...capture(capturer(), city()), game: { ...game(), playerTurn: 2 } }],
];

describe("CaptureActionHandler", () => {
  it("starts to capture the outpost: it takes a tenth of the unit's health off a new capture of 20, and leaves the outpost to whoever held it", () => {
    const { handler, savedCaptures, savedOutposts } = createWorld();

    const result = executePlan(handler, handler.plan(capture(capturer(), city()))!);

    expect(result).toEqual({ name: CAPTURE_ACTION, unit: { ...capturer(), acted: true, captureId: "capture-1" }, target: city(), capture: captureOf(10) });
    expect(savedCaptures).toEqual([captureOf(10)]);
    expect(savedOutposts).toEqual([]);
  });

  it("takes less off for a damaged unit, rounding its tenth up", () => {
    const { handler, savedCaptures } = createWorld();

    const result = executePlan(handler, handler.plan(capture(capturer({ health: 45 }), city()))!);

    expect(result.capture).toEqual(captureOf(15));
    expect(savedCaptures).toEqual([captureOf(15)]);
  });

  it("goes on with the capture the unit already makes, from the health it has left", () => {
    const { handler, loaded, savedCaptures } = createWorld([], [captureOf(15)]);

    executePlan(handler, handler.plan(capture(capturer({ health: 50, captureId: "capture-1" }), city()))!);

    expect(loaded).toEqual([{ id: "capture-1", gameId: "g1", unitId: "capturer" }]);
    expect(savedCaptures).toEqual([captureOf(10)]);
  });

  it.each([[10, 100], [5, 100], [1, 1]])(
    "captures the outpost when the unit takes a capture of %i health to zero or below with its %i health: the outpost is the player's, and the capture is over",
    (health, unitHealth) => {
      const { handler, savedOutposts, savedCaptures, deletedCaptures } = createWorld([], [captureOf(health)]);

      const result = executePlan(handler, handler.plan(capture(capturer({ health: unitHealth, captureId: "capture-1" }), city()))!);

      expect(result).toEqual({ name: CAPTURE_ACTION, unit: { ...capturer({ health: unitHealth }), acted: true, captureId: undefined }, target: city({ playerId: "p1" }), capture: captureOf(health - Math.ceil(unitHealth / 10)) });
      expect(savedOutposts).toEqual([city({ playerId: "p1" })]);
      expect(deletedCaptures).toEqual([captureOf(health).identifier]);
      expect(savedCaptures).toEqual([]);
    },
  );

  it("captures an outpost another player holds, which stays theirs until the capture is over, on a later turn", () => {
    const { handler, savedOutposts, savedUnits } = createWorld();

    executePlan(handler, handler.plan(capture(capturer(), city({ playerId: "p2" })))!);
    expect(savedOutposts).toEqual([]);
    executePlan(handler, handler.plan(capture({ ...savedUnits[0], acted: false }, city({ playerId: "p2" })))!);

    expect(savedOutposts).toEqual([city({ playerId: "p1" })]);
    expect(savedUnits.map(({ captureId }) => captureId)).toEqual(["capture-1", undefined]);
  });

  it("refuses an outpost a teammate of the unit's player holds, and captures one a player on another team holds", () => {
    const teams: TeamObject[] = [
      { identifier: { id: "team-1", gameId: "g1" }, definition: key("team", "2-player"), playerIds: ["p1", "p3"] },
      { identifier: { id: "team-2", gameId: "g1" }, definition: key("team", "2-player"), playerIds: ["p2"] },
    ];
    const { handler, calls } = createWorld([], [], teams);

    expect(handler.plan(capture(capturer(), city({ playerId: "p3" })))).toBeUndefined();
    expect(calls).toEqual([]);
    expect(handler.plan(capture(capturer(), city({ playerId: "p2" })))).toBeDefined();
  });

  it("marks the unit as acted, names its capture, and changes nothing else about it", () => {
    const { handler, savedUnits } = createWorld();

    executePlan(handler, handler.plan(capture(capturer(), city()))!);

    expect(savedUnits).toEqual([{ ...capturer(), acted: true, captureId: "capture-1" }]);
  });

  it("does not let the unit capture again once it has acted", () => {
    const { handler, savedUnits } = createWorld();

    executePlan(handler, handler.plan(capture(capturer(), city()))!);

    expect(handler.plan(capture(savedUnits[0], city()))).toBeUndefined();
  });

  it("saves the capture, then the unit", () => {
    const { handler, calls } = createWorld();
    executePlan(handler, handler.plan(capture(capturer(), city()))!);
    expect(calls).toEqual(["save capture", "save unit"]);
  });

  it("deletes the capture that is over, then saves the outpost, then the unit", () => {
    const { handler, calls } = createWorld([], [captureOf(10)]);
    executePlan(handler, handler.plan(capture(capturer({ captureId: "capture-1" }), city()))!);
    expect(calls).toEqual(["delete capture", "save outpost", "save unit"]);
  });

  it("previews the unit, the outpost and the capture executing saves, and saves and deletes nothing", () => {
    const { handler, calls } = createWorld([], [captureOf(10)]);

    expect(handler.preview(handler.plan(capture(capturer(), city()))!)).toEqual({ name: CAPTURE_ACTION, unit: { ...capturer(), acted: true, captureId: "capture-1" }, target: city(), capture: captureOf(10) });
    expect(handler.preview(handler.plan(capture(capturer({ captureId: "capture-1" }), city()))!)).toEqual({ name: CAPTURE_ACTION, unit: { ...capturer(), acted: true }, target: city({ playerId: "p1" }), capture: captureOf(0) });
    expect(calls).toEqual([]);
  });

  it("follows the capture definition the unit's definition names, not one named after the unit, and gives it to the capture", () => {
    const { handler } = createWorld();
    expect(handler.plan(capture(capturer({ definition: "scout" }), city()))?.capture.definition).toEqual(key("capture", "infantry"));
  });

  it("refuses a unit transported by a transporter, and saves nothing", () => {
    const { handler, calls } = createWorld([transportOf("g1", "capturer")]);

    expect(handler.plan(capture(capturer(), city()))).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("captures when only a transporter of another game holds a unit with the unit's id", () => {
    const { handler } = createWorld([transportOf("g2", "capturer")]);
    expect(handler.plan(capture(capturer(), city()))).toBeDefined();
  });

  it.each(refused)("refuses when %s, and saves nothing", (_reason, actionInput) => {
    const { handler, calls } = createWorld();

    expect(handler.plan(actionInput)).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("changes nothing it was given", () => {
    const { handler } = createWorld([], [captureOf(10)]);
    const actionInput = capture(capturer({ captureId: "capture-1" }), city());
    const before = JSON.stringify(actionInput);

    executePlan(handler, handler.plan(actionInput)!);

    expect(JSON.stringify(actionInput)).toBe(before);
  });
});
