import type { BaseObject, Definition, DefinitionKey, DefinitionService, Id, ObjectService } from "@tac-tics/api";
import type { GameObject, MoveDefinition, MoveObject, PlayerObject, SpendFuelActionInput, StealthDefinition, StealthObject, TransportObject, UnitDefinition, UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { SPEND_FUEL_ACTION, SpendFuelActionHandlerImpl } from "../spend-fuel";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const unitDefinition = (name: string, move: string, fuelDaily: number): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 1000,
  fuelMax: 99,
  fuelDaily,
  moveMax: 3,
  move: key("move", move),
  ignoreDefense: false,
  attacks: [],
  capture: undefined,
  transport: undefined,
  supply: undefined,
  stealth: undefined,
});

const moveDefinition = (name: string, destroyedWithoutFuel: boolean): MoveDefinition => ({ definition: key("move", name), cost: [], destroyedWithoutFuel });

const definitions: Definition[] = [
  unitDefinition("fighter", "air", 5),
  unitDefinition("cruiser", "sea", 1),
  unitDefinition("lander", "transport", 1),
  unitDefinition("tank", "tread", 0),
  unitDefinition("rover", "tread", 1),
  moveDefinition("air", true),
  moveDefinition("sea", true),
  moveDefinition("transport", true),
  moveDefinition("tread", false),
  { definition: key("stealth", "dive"), cost: 5, allowed: [] } as StealthDefinition,
];

/** The move definition of each kind of unit, and of the ghost, whose own definition is not known. */
const MOVES: Record<string, string> = { fighter: "air", cruiser: "sea", lander: "transport", tank: "tread", rover: "tread", ghost: "air" };

const game = (playerTurn = 1): GameObject => ({ identifier: { id: "g1" }, definition: key("game", "2-player"), turn: 0, playerTurn, mapId: "m1", winId: undefined });

const player = (id: string, order: number): PlayerObject => ({ identifier: { id, gameId: "g1" }, definition: key("player", "orange-star"), order, funds: 0, defeated: false });

const twoPlayers = [player("p1", 0), player("p2", 1)];

/** The unit `id` of the kind `name` and of `playerId`, with the move `move-<id>` and the attack `attack-<id>`, and the transport `transport-<id>` if it is a lander. */
const unitOf = (id: string, name: string, playerId = "p2", gameId = "g1"): UnitObject => ({
  identifier: { id, gameId },
  definition: key("unit", name),
  position: { x: 0, y: 0 },
  moved: false,
  acted: false,
  health: 100,
  playerId,
  moveId: `move-${id}`,
  attackIds: [`attack-${id}`],
  transportId: name === "lander" ? `transport-${id}` : undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId: undefined,
});

/** The move of the unit `unitId` of the kind `name`, with `fuel` left. */
const moveOf = (unitId: string, name: string, fuel: number, gameId = "g1"): MoveObject => ({
  identifier: { id: `move-${unitId}`, gameId, unitId },
  definition: key("move", MOVES[name]),
  fuel,
});

/** The transport of the lander `unitId`, holding the units `unitIds`. */
const transportOf = (unitId: string, unitIds: string[]): TransportObject => ({
  identifier: { id: `transport-${unitId}`, gameId: "g1", unitId },
  definition: key("transport", "lander"),
  unitIds,
});

/**
 * A spend-fuel handler on a definition service that knows `definitions`, and an object service that holds `units`, `moves`, `transports` and `players`.
 * It remembers every move saved, and the scope and id of every object deleted, in order.
 */
function createWorld(units: UnitObject[], moves: MoveObject[], transports: TransportObject[] = [], players = twoPlayers, stealths: StealthObject[] = []) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>({ scope, name }: DefinitionKey): D | undefined {
      return known.get(`${scope}:${name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };
  const savedMoves: MoveObject[] = [];
  const deleted: string[] = [];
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
      const { id, gameId, unitId } = identifier as MoveObject["identifier"];
      const objects: BaseObject<Id>[] = scope === "move" ? moves : scope === "unit" ? units : scope === "stealth" ? stealths : unexpected(`load in the scope "${scope}"`);
      const object = objects.find(({ identifier: candidate }) => JSON.stringify(candidate) === JSON.stringify(scope === "unit" ? { id, gameId } : { id, gameId, unitId }));
      return object && (structuredClone(object) as unknown as O);
    },
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      deleted.push(`${scope}:${identifier.id}`);
      return (scope === "transport" ? transports.find(({ identifier: candidate }) => candidate.id === identifier.id) : undefined) as unknown as O | undefined;
    },
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      if (scope !== "move") {
        unexpected(`save in the scope "${scope}"`);
      }
      savedMoves.push(object as unknown as MoveObject);
      return object.identifier;
    },
  };
  return { handler: new SpendFuelActionHandlerImpl(objectService, definitionService), savedMoves, deleted };
}

/** The daily fuel of the game, on the turn of the player of the order `playerTurn`, the second of two players unless it says otherwise. */
const spendFuel = (playerTurn = 1): SpendFuelActionInput => ({ name: SPEND_FUEL_ACTION, game: game(playerTurn) });

describe("SPEND_FUEL_ACTION", () => {
  it("is the action named spend-fuel", () => {
    expect(SPEND_FUEL_ACTION).toBe("spend-fuel");
  });
});

describe("SpendFuelActionHandlerImpl", () => {
  it("spends the daily fuel of the definition of each unit of the player whose turn it is, and saves its move", () => {
    const world = createWorld([unitOf("u1", "fighter"), unitOf("u2", "cruiser")], [moveOf("u1", "fighter", 40), moveOf("u2", "cruiser", 40)]);

    const result = executePlan(world.handler, world.handler.plan(spendFuel())!);

    expect(result).toEqual({ name: SPEND_FUEL_ACTION, moves: [moveOf("u1", "fighter", 35), moveOf("u2", "cruiser", 39)], destroyed: [] });
    expect(world.savedMoves).toEqual(result.moves);
    expect(world.deleted).toEqual([]);
  });

  it("leaves out a unit whose definition spends no fuel a day, such as a tank", () => {
    const { handler } = createWorld([unitOf("u1", "tank")], [moveOf("u1", "tank", 10)]);

    expect(handler.plan(spendFuel())).toEqual({ name: SPEND_FUEL_ACTION, moves: [], fuels: [], destroyed: [] });
  });

  it("destroys a unit whose move definition is destroyed without fuel once it has none, such as a fighter that crashes, with its move and attacks", () => {
    const world = createWorld([unitOf("u1", "fighter")], [moveOf("u1", "fighter", 3)]);

    const result = executePlan(world.handler, world.handler.plan(spendFuel())!);

    expect(result.moves).toEqual([moveOf("u1", "fighter", 0)]);
    expect(result.destroyed).toEqual([unitOf("u1", "fighter")]);
    expect(world.deleted).toEqual(["unit:u1", "move:move-u1", "attack:attack-u1"]);
  });

  it("destroys the units a transporter holds along with it, such as the cargo of a lander that sinks", () => {
    const units = [unitOf("l1", "lander"), unitOf("t1", "tank")];
    const world = createWorld(units, [moveOf("l1", "lander", 1), moveOf("t1", "tank", 10)], [transportOf("l1", ["t1"])]);

    executePlan(world.handler, world.handler.plan(spendFuel())!);

    expect(world.deleted).toEqual(["unit:l1", "move:move-l1", "attack:attack-l1", "transport:transport-l1", "unit:t1", "move:move-t1", "attack:attack-t1"]);
  });

  it("leaves a unit whose move definition is not destroyed without fuel on the map with none, never less", () => {
    const world = createWorld([unitOf("u1", "rover"), unitOf("u2", "rover")], [moveOf("u1", "rover", 1), moveOf("u2", "rover", 0)]);

    const result = executePlan(world.handler, world.handler.plan(spendFuel())!);

    expect(result).toEqual({ name: SPEND_FUEL_ACTION, moves: [moveOf("u1", "rover", 0), moveOf("u2", "rover", 0)], destroyed: [] });
    expect(world.deleted).toEqual([]);
  });

  it("spends nothing of a unit a transporter holds", () => {
    const units = [unitOf("l1", "lander"), unitOf("f1", "fighter")];
    const { handler } = createWorld(units, [moveOf("l1", "lander", 50), moveOf("f1", "fighter", 3)], [transportOf("l1", ["f1"])]);

    expect(handler.plan(spendFuel())).toEqual({ name: SPEND_FUEL_ACTION, moves: [moveOf("l1", "lander", 50)], fuels: [49], destroyed: [] });
  });

  it("spends the daily fuel of the definition of the stealth of a unit in stealth, in place of its own, such as a dived sub", () => {
    const sub = { ...unitOf("u1", "cruiser"), stealthId: "stealth-1" };
    const stealth: StealthObject = { identifier: { id: "stealth-1", gameId: "g1", unitId: "u1" }, definition: key("stealth", "dive") };
    const { handler } = createWorld([sub], [moveOf("u1", "cruiser", 40)], [], twoPlayers, [stealth]);

    expect(handler.plan(spendFuel())?.fuels).toEqual([35]);
  });

  it("spends the daily fuel of the unit's own definition when its stealth is not held", () => {
    const sub = { ...unitOf("u1", "cruiser"), stealthId: "stealth-1" };
    const { handler } = createWorld([sub], [moveOf("u1", "cruiser", 40)]);

    expect(handler.plan(spendFuel())?.fuels).toEqual([39]);
  });

  it("spends only the fuel of the units of the player whose turn it is, in the game", () => {
    const units = [unitOf("u1", "fighter", "p1"), unitOf("u2", "fighter", "p2", "g2")];
    const { handler } = createWorld(units, [moveOf("u1", "fighter", 3), moveOf("u2", "fighter", 3, "g2")]);

    expect(handler.plan(spendFuel())?.moves).toEqual([]);
  });

  it("leaves out a unit whose definition or move is not known", () => {
    const { handler } = createWorld([unitOf("u1", "ghost"), unitOf("u2", "fighter")], [moveOf("u1", "ghost", 3)]);

    expect(handler.plan(spendFuel())?.moves).toEqual([]);
  });

  it("plans nothing for a game in which no player has the order of the turn", () => {
    const { handler } = createWorld([unitOf("u1", "fighter")], [moveOf("u1", "fighter", 3)]);

    expect(handler.plan(spendFuel(2))).toBeUndefined();
  });

  it("previews the fuel each unit has left and the units destroyed, and saves nothing", () => {
    const world = createWorld([unitOf("u1", "fighter")], [moveOf("u1", "fighter", 3)]);
    const plan = world.handler.plan(spendFuel())!;

    const result = world.handler.preview(plan);

    expect(result).toEqual({ name: SPEND_FUEL_ACTION, moves: [moveOf("u1", "fighter", 0)], destroyed: [unitOf("u1", "fighter")] });
    expect(world.handler.preview(plan)).toEqual(result);
    expect(world.savedMoves).toEqual([]);
    expect(world.deleted).toEqual([]);
  });
});
