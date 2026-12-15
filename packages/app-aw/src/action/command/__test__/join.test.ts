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
  JoinActionInput,
  MoveObject,
  PlayerObject,
  TransportObject,
  UnitDefinition,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { JOIN_ACTION, JoinActionHandlerImpl } from "../join";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const unitDefinition = (name: string, attacks: string[]): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 7000,
  fuelMax: 60,
  fuelDaily: 0,
  moveMax: 6,
  move: key("move", "tread"),
  ignoreDefense: false,
  attacks: attacks.map((attack) => key("attack", attack)),
  capture: undefined,
  transport: undefined,
  supply: undefined,
  stealth: undefined,
});

const attackDefinition = (name: string, ammoMax: number): AttackDefinition => ({
  definition: key("attack", name),
  ammoMax,
  rangeMin: 1,
  rangeMax: 1,
  damage: [],
});

const definitions: Definition[] = [
  unitDefinition("tank", ["cannon", "gun"]),
  unitDefinition("recon", ["gun"]),
  attackDefinition("cannon", 9),
  attackDefinition("gun", 99),
];

/** The players of the game: p1, whose turn it is, and p2. */
const players: PlayerObject[] = [
  { identifier: { id: "p1", gameId: "g1" }, definition: key("player", "orange-star"), order: 0, funds: 0, defeated: false },
  { identifier: { id: "p2", gameId: "g1" }, definition: key("player", "blue-moon"), order: 1, funds: 0, defeated: false },
];

/** The move of the unit `unitId`, with `fuel`. */
const moveOf = (unitId: string, fuel: number): MoveObject => ({ identifier: { id: "move-1", gameId: "g1", unitId }, definition: key("move", "tread"), fuel });

/** The attack `id` of the unit `unitId`, of the attack definition `name`, with `ammo`. */
const attackOf = (unitId: string, id: string, name: string, ammo: number): AttackObject => ({ identifier: { id, gameId: "g1", unitId }, definition: key("attack", name), ammo });

/** The transport of the transporter `unitId`, holding the units `unitIds`. */
const transportOf = (unitId: string, unitIds: string[] = []): TransportObject => ({ identifier: { id: "transport-1", gameId: "g1", unitId }, definition: key("transport", "apc"), unitIds });

/** The saved move and attacks of the target, with 10 fuel, 3 cannon rounds and 40 machine gun rounds, and those of the joining unit, with the full fuel and ammo it had before it moved. */
const objects = (): { moves: MoveObject[]; attacks: AttackObject[] } => ({
  moves: [moveOf("target", 10), moveOf("joiner", 60)],
  attacks: [attackOf("target", "attack-1", "cannon", 3), attackOf("target", "attack-2", "gun", 40), attackOf("joiner", "attack-1", "cannon", 2), attackOf("joiner", "attack-2", "gun", 50)],
});

/**
 * A join handler on a definition service that knows `definitions`, and an object service that holds the `players`, `transports`, and the `moves` and
 * `attacks` of the units, by default those of `objects`. It remembers every save and delete, in order, as "save unit", "delete move" and so on, and what was saved.
 */
function createWorld(transports: TransportObject[] = [], { moves, attacks } = objects()) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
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
  const isSame = (a: UnitReferenceId, b: UnitReferenceId) => a.id === b.id && a.gameId === b.gameId && a.unitId === b.unitId;
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const held: BaseObject<Id>[] = scope === "player" ? players : scope === "transport" ? transports : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(held.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, structuredClone(object)])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      const held: BaseObject<UnitReferenceId>[] = scope === "move" ? moves : scope === "attack" ? attacks : unexpected(`load in the scope "${scope}"`);
      return structuredClone(held.find((object) => isSame(object.identifier, identifier as UnitReferenceId))) as O | undefined;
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

  return { handler: new JoinActionHandlerImpl(objectService, definitionService), calls, saved };
}

const game = (playerTurn = 0): GameObject => ({ identifier: { id: "g1" }, definition: key("game", "2-player"), turn: 0, playerTurn, mapId: "m1", winId: undefined });

type UnitOptions = Partial<Pick<UnitObject, "position" | "health" | "playerId" | "moveId" | "attackIds" | "transportId" | "captureId" | "supplyId" | "moved" | "acted">> & { gameId?: string; definition?: string };

const tank = (id: string, { gameId = "g1", definition = "tank", ...options }: UnitOptions): UnitObject => ({
  identifier: { id, gameId },
  definition: key("unit", definition),
  position: { x: 1, y: 1 },
  moved: false,
  acted: false,
  health: 100,
  playerId: "p1",
  moveId: "move-1",
  attackIds: ["attack-1", "attack-2"],
  transportId: undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId: undefined,
  ...options,
});

/** The unit that joins, with 30 health, as the move before the join leaves it: on the target's square at (1, 1), as moved. */
const joiner = (options: UnitOptions = {}) => tank("joiner", { health: 30, moved: true, ...options });
/** The unit joined into, with 40 health, at (1, 1). */
const target = (options: UnitOptions = {}) => tank("target", { health: 40, ...options });

/** The join of `who` into `into`, with the move of `who` as the move before the join leaves it, with 20 fuel, on the turn of the player of the order `playerTurn`. */
const joinInto = (who: UnitObject, into: UnitObject, playerTurn = 0, move = moveOf("joiner", 20)): JoinActionInput => ({ name: JOIN_ACTION, game: game(playerTurn), unit: who, move, target: into });

/** The joins the join handler refuses, and why. */
const refused: [reason: string, build: () => { world: ReturnType<typeof createWorld>; actionInput: JoinActionInput }][] = [
  ["the unit has already acted", () => ({ world: createWorld(), actionInput: joinInto(joiner({ acted: true }), target()) })],
  ["the unit is the target itself", () => ({ world: createWorld(), actionInput: joinInto(target(), target()) })],
  ["the target is an enemy", () => ({ world: createWorld(), actionInput: joinInto(joiner(), target({ playerId: "p2" })) })],
  ["the unit is not on the target's square", () => ({ world: createWorld(), actionInput: joinInto(joiner({ position: { x: 0, y: 1 } }), target()) })],
  ["the target is of another kind", () => ({ world: createWorld(), actionInput: joinInto(joiner(), target({ definition: "recon" })) })],
  ["the target has full health", () => ({ world: createWorld(), actionInput: joinInto(joiner(), target({ health: 100 })) })],
  ["it is not the turn of the unit's player", () => ({ world: createWorld(), actionInput: joinInto(joiner(), target(), 1) })],
  ["no player has the order of the turn", () => ({ world: createWorld(), actionInput: joinInto(joiner(), target(), 2) })],
  ["the unit is transported by a transporter", () => ({ world: createWorld([transportOf("lander", ["joiner"])]), actionInput: joinInto(joiner(), target()) })],
  ["the target is transported by a transporter", () => ({ world: createWorld([transportOf("lander", ["target"])]), actionInput: joinInto(joiner(), target()) })],
  ["the unit holds units in its transport", () => ({ world: createWorld([transportOf("joiner", ["rider"])]), actionInput: joinInto(joiner({ transportId: "transport-1" }), target()) })],
  ["the target holds units in its transport", () => ({ world: createWorld([transportOf("target", ["rider"])]), actionInput: joinInto(joiner(), target({ transportId: "transport-1" })) })],
  ["the unit is in another game", () => ({ world: createWorld(), actionInput: joinInto(joiner({ gameId: "g2" }), target()) })],
  ["the target is in another game", () => ({ world: createWorld(), actionInput: joinInto(joiner(), target({ gameId: "g2" })) })],
  ["the kind of both is not defined", () => ({ world: createWorld(), actionInput: joinInto(joiner({ definition: "ghost" }), target({ definition: "ghost" })) })],
  ["the target's move is not held", () => ({ world: createWorld(), actionInput: joinInto(joiner(), target({ moveId: "nowhere" })) })],
  ["an attack of the target is not defined", () => ({ world: createWorld([], { ...objects(), attacks: [attackOf("target", "attack-1", "ghost", 3)] }), actionInput: joinInto(joiner(), target()) })],
];

describe("JOIN_ACTION", () => {
  it("is the action named join", () => {
    expect(JOIN_ACTION).toBe("join");
  });
});

describe("JoinActionHandlerImpl", () => {
  it("joins the unit into the target: the target, as acted, gets the sum of both units' health, fuel and ammo of each attack, and the unit is given back to be deleted", () => {
    const { handler } = createWorld();

    const result = executePlan(handler, handler.plan(joinInto(joiner(), target()))!);

    expect(result).toEqual({
      name: JOIN_ACTION,
      unit: joiner(),
      target: target({ health: 70, acted: true }),
      move: moveOf("target", 30),
      attacks: [attackOf("target", "attack-1", "cannon", 5), attackOf("target", "attack-2", "gun", 90)],
    });
  });

  it("joins nothing past full: health, fuel and ammo stop at the most the kind and each of its attacks hold", () => {
    const { handler } = createWorld([], { moves: [moveOf("target", 50)], attacks: [attackOf("target", "attack-1", "cannon", 8), attackOf("target", "attack-2", "gun", 99), attackOf("joiner", "attack-1", "cannon", 9), attackOf("joiner", "attack-2", "gun", 99)] });

    const result = handler.preview(handler.plan(joinInto(joiner({ health: 100 }), target({ health: 90 }), 0, moveOf("joiner", 50)))!);

    expect(result.target.health).toBe(100);
    expect(result.move.fuel).toBe(60);
    expect(result.attacks.map(({ ammo }) => ammo)).toEqual([9, 99]);
  });

  it("joins the fuel of the move it is given, as the move before the join leaves it, not the fuel saved before the move", () => {
    const { handler } = createWorld();
    expect(handler.preview(handler.plan(joinInto(joiner(), target(), 0, moveOf("joiner", 5)))!).move.fuel).toBe(15);
  });

  it("joins each attack of the target with the unit's attack of the same definition, whatever their ids or order", () => {
    const { handler } = createWorld([], { ...objects(), attacks: [attackOf("target", "attack-1", "cannon", 3), attackOf("target", "attack-2", "gun", 40), attackOf("joiner", "gun-1", "gun", 50), attackOf("joiner", "cannon-1", "cannon", 2)] });
    const result = handler.preview(handler.plan(joinInto(joiner({ attackIds: ["gun-1", "cannon-1"] }), target()))!);
    expect(result.attacks.map(({ ammo }) => ammo)).toEqual([5, 90]);
  });

  it("joins into a target that has acted, and keeps its capture of the outpost under it", () => {
    const { handler } = createWorld();
    const result = handler.preview(handler.plan(joinInto(joiner(), target({ acted: true, captureId: "capture-1" })))!);
    expect(result.target).toMatchObject({ acted: true, captureId: "capture-1" });
  });

  it("joins a unit with an empty transport of its own into a target with one", () => {
    const { handler } = createWorld([transportOf("joiner"), { ...transportOf("target"), identifier: { id: "transport-2", gameId: "g1", unitId: "target" } }]);
    expect(handler.plan(joinInto(joiner({ transportId: "transport-1" }), target({ transportId: "transport-2" })))).toBeDefined();
  });

  it("plans the join with the unit, the target, the target's move and attacks, and the sums, and saves nothing", () => {
    const { handler, calls } = createWorld();
    expect(handler.plan(joinInto(joiner(), target()))).toEqual({
      name: JOIN_ACTION,
      unit: joiner(),
      target: target(),
      move: moveOf("target", 10),
      attacks: [attackOf("target", "attack-1", "cannon", 3), attackOf("target", "attack-2", "gun", 40)],
      health: 70,
      fuel: 30,
      ammos: [5, 90],
    });
    expect(calls).toEqual([]);
  });

  it("previews what executing gives, and saves nothing", () => {
    const { handler, calls } = createWorld();
    const actionInput = joinInto(joiner(), target());
    expect(handler.preview(handler.plan(actionInput)!)).toEqual(executePlan(createWorld().handler, createWorld().handler.plan(actionInput)!));
    expect(calls).toEqual([]);
  });

  it("deletes the unit with its move, its attacks, its supply and its transport, then saves the target, its move and its attacks", () => {
    const { handler, calls, saved } = createWorld([transportOf("joiner")]);

    const result = executePlan(handler, handler.plan(joinInto(joiner({ supplyId: "supply-1", transportId: "transport-1" }), target()))!);

    expect(calls).toEqual(["delete unit", "delete move", "delete attack", "delete attack", "delete supply", "delete transport", "save unit", "save move", "save attack", "save attack"]);
    expect(saved).toEqual([result.target, result.move, ...result.attacks]);
  });

  it.each(refused)("refuses when %s, and saves nothing", (_reason, build) => {
    const { world, actionInput } = build();

    expect(world.handler.plan(actionInput)).toBeUndefined();
    expect(world.calls).toEqual([]);
  });

  it("changes nothing it was given", () => {
    const { handler } = createWorld();
    const actionInput = joinInto(joiner(), target());
    const before = structuredClone(actionInput);

    executePlan(handler, handler.plan(actionInput)!);

    expect(actionInput).toEqual(before);
  });
});
