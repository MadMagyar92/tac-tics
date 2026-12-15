import type {
  BaseObject,
  DefinitionKey,
  Id,
  ObjectService,
} from "@tac-tics/api";
import type {
  GameObject,
  PlayerObject,
  TransportObject,
  UnitObject,
  WaitActionInput,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { WAIT_ACTION, WaitActionHandlerImpl } from "../wait";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

/** The players of the game: p1, whose turn it is, and p2. */
const players: PlayerObject[] = [
  { identifier: { id: "p1", gameId: "g1" }, definition: key("player", "orange-star"), order: 0, funds: 0, defeated: false },
  { identifier: { id: "p2", gameId: "g1" }, definition: key("player", "blue-moon"), order: 1, funds: 0, defeated: false },
];

/** The transport of the transporter `unitId`, holding the units `unitIds`. */
const transportOf = (unitId: string, unitIds: string[] = [], gameId = "g1"): TransportObject => ({
  identifier: { id: "transport-1", gameId, unitId },
  definition: key("transport", "apc"),
  unitIds,
});

/** A wait handler on an object service that holds the `players` and `transports`. It remembers every save, in order. */
function createWorld(transports: TransportObject[] = []) {
  /** Every save, as "save unit", in order. */
  const calls: string[] = [];
  const savedUnits: UnitObject[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "transport" ? transports : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, structuredClone(object)])) as unknown as Map<O["identifier"], O>;
    },
    load: (scope) => unexpected(`load in the scope "${scope}"`),
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: (scope) => unexpected(`delete in the scope "${scope}"`),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      calls.push(`save ${scope}`);
      if (scope !== "unit") {
        unexpected(`save in the scope "${scope}"`);
      }
      savedUnits.push(object as unknown as UnitObject);
      return object.identifier;
    },
  };

  return { handler: new WaitActionHandlerImpl(objectService), calls, savedUnits };
}

const game = (playerTurn = 0): GameObject => ({ identifier: { id: "g1" }, definition: key("game", "2-player"), turn: 0, playerTurn, mapId: "m1", winId: undefined });

type UnitOptions = { x?: number; y?: number; playerId?: string; gameId?: string; captureId?: string; moved?: boolean; acted?: boolean };

/** The unit that waits, an infantry of p1 at (0, 0) by default. */
const waiter = ({ x = 0, y = 0, playerId = "p1", gameId = "g1", captureId = undefined, moved = false, acted = false }: UnitOptions = {}): UnitObject => ({
  identifier: { id: "waiter", gameId },
  definition: key("unit", "infantry"),
  position: { x, y },
  moved,
  acted,
  health: 100,
  playerId,
  moveId: "walk",
  attackIds: [],
  transportId: undefined,
  captureId,
  supplyId: undefined,
  stealthId: undefined,
});

/** The wait of `who` on the turn of the player of the order `playerTurn`. */
const wait = (who: UnitObject, playerTurn = 0): WaitActionInput => ({ name: WAIT_ACTION, game: game(playerTurn), unit: who });

/** The waits the wait handler refuses, and why. */
const refused: [reason: string, build: () => { world: ReturnType<typeof createWorld>; actionInput: WaitActionInput }][] = [
  ["the unit has already acted", () => ({ world: createWorld(), actionInput: wait(waiter({ acted: true })) })],
  ["the unit is in another game", () => ({ world: createWorld(), actionInput: wait(waiter({ gameId: "g2" })) })],
  ["it is not the turn of the unit's player", () => ({ world: createWorld(), actionInput: wait(waiter(), 1) })],
  ["no player has the order of the turn", () => ({ world: createWorld(), actionInput: wait(waiter(), 2) })],
  ["the unit is transported by a transporter", () => ({ world: createWorld([transportOf("apc", ["waiter"])]), actionInput: wait(waiter()) })],
];

describe("WAIT_ACTION", () => {
  it("is the action named wait", () => {
    expect(WAIT_ACTION).toBe("wait");
  });
});

describe("WaitActionHandlerImpl", () => {
  describe("plan", () => {
    it("waits with the unit as it is given", () => {
      expect(createWorld().handler.plan(wait(waiter()))).toEqual({ name: WAIT_ACTION, unit: waiter() });
    });

    it("waits with a unit given where a move not yet saved leaves it", () => {
      const moved = waiter({ x: 1, moved: true });
      expect(createWorld().handler.plan(wait(moved))).toEqual({ name: WAIT_ACTION, unit: moved });
    });

    it.each(refused)("is refused when %s, and saves nothing", (_reason, build) => {
      const { world, actionInput } = build();
      expect(world.handler.plan(actionInput)).toBeUndefined();
      expect(world.calls).toEqual([]);
    });
  });

  describe("preview", () => {
    it("gives the unit where it is given, as acted, and saves nothing", () => {
      const { handler, calls } = createWorld();
      expect(handler.preview(handler.plan(wait(waiter({ x: 2, moved: true })))!)).toEqual({ name: WAIT_ACTION, unit: waiter({ x: 2, moved: true, acted: true }) });
      expect(calls).toEqual([]);
    });

    it("keeps the capture of a unit that waits on the outpost it is capturing", () => {
      const { handler } = createWorld();
      expect(handler.preview(handler.plan(wait(waiter({ captureId: "capture-1" })))!).unit.captureId).toBe("capture-1");
    });
  });

  describe("execute", () => {
    it("saves only the unit, as acted", () => {
      const { handler, calls, savedUnits } = createWorld();
      executePlan(handler, handler.plan(wait(waiter()))!);
      expect(calls).toEqual(["save unit"]);
      expect(savedUnits).toEqual([waiter({ acted: true })]);
    });

    it("cannot let the unit wait again once it has waited", () => {
      const { handler, savedUnits } = createWorld();
      executePlan(handler, handler.plan(wait(waiter()))!);
      expect(handler.plan(wait(savedUnits[0]))).toBeUndefined();
    });

    it("changes nothing it was given", () => {
      const { handler } = createWorld();
      const actionInput = wait(waiter({ x: 2, moved: true }));
      const before = structuredClone(actionInput);
      executePlan(handler, handler.plan(actionInput)!);
      expect(actionInput).toEqual(before);
    });
  });
});
