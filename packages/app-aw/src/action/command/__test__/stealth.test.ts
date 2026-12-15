import type { BaseObject, Definition, DefinitionKey, DefinitionService, Id, ObjectService } from "@tac-tics/api";
import type { GameObject, PlayerObject, StealthActionInput, StealthDefinition, StealthObject, TransportObject, UnitDefinition, UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { STEALTH_ACTION, StealthActionHandlerImpl } from "../stealth";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const unitDefinition = (name: string, stealth: string | undefined): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 20000,
  fuelMax: 60,
  fuelDaily: 1,
  moveMax: 5,
  ignoreDefense: false,
  move: key("move", "sea"),
  attacks: [],
  capture: undefined,
  transport: undefined,
  supply: undefined,
  stealth: stealth === undefined ? undefined : key("stealth", stealth),
});

const stealthDefinition: StealthDefinition = { definition: key("stealth", "dive"), cost: 5, allowed: [{ unit: key("unit", "cruiser") }, { unit: key("unit", "sub") }] };

/** A sub that dives, a cruiser that cannot, and a ghost whose stealth definition is not known. */
const definitions: Definition[] = [unitDefinition("sub", "dive"), unitDefinition("cruiser", undefined), unitDefinition("ghost", "vanish"), stealthDefinition];

/** The players of the game: p1, whose turn it is, and p2. */
const players: PlayerObject[] = [
  { identifier: { id: "p1", gameId: "g1" }, definition: key("player", "orange-star"), order: 0, funds: 0, defeated: false },
  { identifier: { id: "p2", gameId: "g1" }, definition: key("player", "blue-moon"), order: 1, funds: 0, defeated: false },
];

const game = (): GameObject => ({ identifier: { id: "g1" }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1", winId: undefined });

/** The unit "u1" of the kind `name` and of `playerId`, in stealth with the stealth "stealth-1" when `stealthId` says so. */
const unitOf = (name = "sub", playerId = "p1", stealthId: string | undefined = undefined): UnitObject => ({
  identifier: { id: "u1", gameId: "g1" },
  definition: key("unit", name),
  position: { x: 2, y: 3 },
  moved: true,
  acted: false,
  health: 100,
  playerId,
  moveId: "move-1",
  attackIds: [],
  transportId: undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId,
});

/** The stealth "stealth-1" of the unit "u1". */
const stealthOf = (): StealthObject => ({ identifier: { id: "stealth-1", gameId: "g1", unitId: "u1" }, definition: key("stealth", "dive") });

/**
 * A stealth handler on a definition service that knows `definitions`, and an object service that holds the `players`, `transports` and `stealths`. It
 * remembers every save and delete, as "save unit", "delete stealth" and so on, in order, and every unit and stealth saved.
 */
function createWorld(stealths: StealthObject[] = [], transports: TransportObject[] = []) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>({ scope, name }: DefinitionKey): D | undefined {
      return known.get(`${scope}:${name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };
  const calls: string[] = [];
  const saved: BaseObject<Id>[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "transport" ? transports : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "stealth") {
        return unexpected(`load in the scope "${scope}"`);
      }
      return stealths.find(({ identifier: candidate }) => JSON.stringify(candidate) === JSON.stringify(identifier)) as unknown as O | undefined;
    },
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete<O extends BaseObject<Id>>(scope: string) {
      calls.push(`delete ${scope}`);
      return undefined as O | undefined;
    },
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      calls.push(`save ${scope}`);
      saved.push(object);
      return object.identifier;
    },
  };
  return { handler: new StealthActionHandlerImpl(objectService, definitionService), calls, saved };
}

const stealth = (unit: UnitObject): StealthActionInput => ({ name: STEALTH_ACTION, game: game(), unit });

describe("STEALTH_ACTION", () => {
  it("is the action named stealth", () => {
    expect(STEALTH_ACTION).toBe("stealth");
  });
});

describe("StealthActionHandlerImpl", () => {
  it("takes a unit into stealth with a new stealth of the stealth definition its definition names, which holds nothing else, and marks it as acted", () => {
    const world = createWorld();

    const result = executePlan(world.handler, world.handler.plan(stealth(unitOf()))!);

    expect(result).toEqual({ name: STEALTH_ACTION, unit: { ...unitOf(), acted: true, stealthId: "stealth-1" }, stealth: stealthOf() });
    expect(world.calls).toEqual(["save stealth", "save unit"]);
    expect(world.saved).toEqual([stealthOf(), result.unit]);
  });

  it("takes a unit in stealth out of it, deletes its stealth, and marks it as acted", () => {
    const world = createWorld([stealthOf()]);

    const result = executePlan(world.handler, world.handler.plan(stealth(unitOf("sub", "p1", "stealth-1")))!);

    expect(result).toEqual({ name: STEALTH_ACTION, unit: { ...unitOf(), acted: true, stealthId: undefined }, stealth: stealthOf() });
    expect(world.calls).toEqual(["delete stealth", "save unit"]);
  });

  it.each([
    ["has acted", { ...unitOf(), acted: true }, []],
    ["is not of the player whose turn it is", unitOf("sub", "p2"), []],
    ["is held by a transporter", unitOf(), [{ identifier: { id: "transport-1", gameId: "g1", unitId: "lander-1" }, definition: key("transport", "lander"), unitIds: ["u1"] }]],
    ["has no stealth in its definition", unitOf("cruiser"), []],
    ["has a stealth whose definition is not known", unitOf("ghost"), []],
    ["is not of the game", { ...unitOf(), identifier: { id: "u1", gameId: "g2" } }, []],
  ])("refuses a unit that %s", (_why, unit, transports) => {
    const { handler } = createWorld([], transports as TransportObject[]);

    expect(handler.plan(stealth(unit as UnitObject))).toBeUndefined();
  });

  it("refuses to take a unit out of a stealth that is not held", () => {
    const { handler } = createWorld();

    expect(handler.plan(stealth(unitOf("sub", "p1", "stealth-1")))).toBeUndefined();
  });

  it("previews the unit going into stealth, and saves nothing", () => {
    const world = createWorld();
    const plan = world.handler.plan(stealth(unitOf()))!;

    expect(world.handler.preview(plan)).toEqual(world.handler.preview(plan));
    expect(world.calls).toEqual([]);
  });
});
