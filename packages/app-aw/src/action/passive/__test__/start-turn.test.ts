import type { ObjectService, Position } from "@tac-tics/api";
import { AppScope, type GameObject, type MoveObject, type OutpostObject, type PlayerObject, type StartTurnActionInput, type UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../../__test__/config";
import { AWDefinitionServiceImpl } from "../../../definition/service";
import { AWObjectServiceImpl } from "../../../object/service";
import { executePlan } from "../../__test__/execute";
import { START_TURN_ACTION, StartTurnActionHandlerImpl } from "../start-turn";

/** A start-turn handler on the definitions and objects of the repo's config, with the object service it saves to. */
function createWorld() {
  const objectService = new AWObjectServiceImpl(realAppConfig);
  return { handler: new StartTurnActionHandlerImpl(objectService, new AWDefinitionServiceImpl(realAppConfig)), objectService };
}

/** The start of the turn of game-1, saved on the turn of the player of the order `playerTurn`, player-2 of its two players unless it says otherwise. */
function startTurnOf(objectService: ObjectService, playerTurn = 1): StartTurnActionInput {
  const game = { ...objectService.load<GameObject>(AppScope.Game, { id: "game-1" })!, playerTurn };
  objectService.save<GameObject>(AppScope.Game, game);
  return { name: START_TURN_ACTION, game };
}

/** Adds the unit `id` of player-2, of the kind `name`, at `position`, with `health`, and its move `move-1`, of the move definition `move`, with `fuel` left. */
function addUnitOf(objectService: ObjectService, id: string, name: string, position: Position, health: number, move: string, fuel: number): void {
  const tank = objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;
  objectService.save<UnitObject>(AppScope.Unit, { ...tank, identifier: { id, gameId: "game-1" }, definition: { scope: "unit", name }, playerId: "player-2", position, health, attackIds: [] });
  objectService.save<MoveObject>(AppScope.Move, { identifier: { id: "move-1", gameId: "game-1", unitId: id }, definition: { scope: "move", name: move }, fuel });
}

/** Adds a fighter of player-2 at (0, 0), on an airport of theirs, with fuel for less than a day. */
function addCrashingFighter(objectService: ObjectService): void {
  objectService.save<OutpostObject>(AppScope.Outpost, { identifier: { id: "outpost-900", gameId: "game-1" }, definition: { scope: "outpost", name: "airport" }, position: { x: 0, y: 0 }, playerId: "player-2", deployId: undefined });
  addUnitOf(objectService, "fighter-2", "fighter", { x: 0, y: 0 }, 100, "air", 4);
}

const playerOf = (objectService: ObjectService, id: string) => objectService.load<PlayerObject>(AppScope.Player, { id, gameId: "game-1" })!;

const unitOf = (objectService: ObjectService, id: string) => objectService.load<UnitObject>(AppScope.Unit, { id, gameId: "game-1" });

describe("START_TURN_ACTION", () => {
  it("is the action named start-turn", () => {
    expect(START_TURN_ACTION).toBe("start-turn");
  });
});

describe("StartTurnActionHandlerImpl", () => {
  it("carries out the daily fuel, the funds, the repair and the supply of all units of the player whose turn it is, in order, and holds the result of each", () => {
    const { handler, objectService } = createWorld();

    const result = executePlan(handler, handler.plan(startTurnOf(objectService))!);

    expect(result).toMatchObject({
      name: START_TURN_ACTION,
      spendFuel: { name: "spend-fuel", moves: [], destroyed: [] },
      addFunds: { name: "add-funds", player: { identifier: { id: "player-2" }, funds: 5000 } },
      repairAll: { name: "repair-all", player: { identifier: { id: "player-2" }, funds: 5000 } },
      supplyAll: { name: "supply-all", moves: [], attacks: [] },
    });
    expect(result.loseFuel).toBeUndefined();
    expect(playerOf(objectService, "player-2").funds).toBe(5000);
  });

  it("repairs with the funds added first, so a player who had none can pay for a repair", () => {
    const { handler, objectService } = createWorld();
    addUnitOf(objectService, "infantry-2", "infantry", { x: 11, y: 1 }, 50, "foot", 10); // outpost-026, a factory of player-2

    const result = executePlan(handler, handler.plan(startTurnOf(objectService))!);

    expect(result.repairAll).toMatchObject({ player: { funds: 4800 }, units: [{ identifier: { id: "infantry-2" }, health: 70 }] }); // 5000 for its 5 outposts, less 200: an infantry costs 1000
    expect(playerOf(objectService, "player-2").funds).toBe(4800);
    expect(unitOf(objectService, "infantry-2")?.health).toBe(70);
  });

  it("neither repairs nor refills a unit its daily fuel destroys, which stays destroyed", () => {
    const { handler, objectService } = createWorld();
    addCrashingFighter(objectService);
    addUnitOf(objectService, "infantry-2", "infantry", { x: 5, y: 5 }, 100, "foot", 99);

    const result = executePlan(handler, handler.plan(startTurnOf(objectService))!);

    expect(result.spendFuel.destroyed).toMatchObject([{ identifier: { id: "fighter-2" } }]);
    expect(result.repairAll).toMatchObject({ units: [], moves: [] });
    expect(unitOf(objectService, "fighter-2")).toBeUndefined();
    expect(objectService.load<MoveObject>(AppScope.Move, { id: "move-1", gameId: "game-1", unitId: "fighter-2" })).toBeUndefined();
  });

  it("defeats the player whose last units run dry, ends the game with the win of the other, and neither funds, repairs nor supplies them", () => {
    const { handler, objectService } = createWorld();
    addCrashingFighter(objectService);

    const result = executePlan(handler, handler.plan(startTurnOf(objectService))!);

    expect(result.loseFuel).toMatchObject({ name: "lose-fuel", players: [{ identifier: { id: "player-2" }, defeated: true }], win: { definition: { name: "units" }, playerId: "player-1", reason: "lose-fuel" } });
    expect(result.endGame).toMatchObject({ name: "end-game", game: { winId: "win-1" }, win: { identifier: { id: "win-1" } } });
    expect([result.addFunds, result.repairAll, result.supplyAll]).toEqual([undefined, undefined, undefined]);
    expect(playerOf(objectService, "player-2")).toMatchObject({ defeated: true, funds: 0 });
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })?.winId).toBe("win-1");
  });

  it("defeats the player whose last units run dry with no win while two others play on, and neither funds, repairs nor supplies them", () => {
    const { handler, objectService } = createWorld();
    objectService.save<PlayerObject>(AppScope.Player, { identifier: { id: "player-3", gameId: "game-1" }, definition: { scope: "player", name: "green-earth" }, order: 2, funds: 0, defeated: false });
    addCrashingFighter(objectService);

    const result = executePlan(handler, handler.plan(startTurnOf(objectService))!);

    expect(result.loseFuel).toMatchObject({ players: [{ identifier: { id: "player-2" }, defeated: true }], win: undefined });
    expect([result.addFunds, result.repairAll, result.supplyAll]).toEqual([undefined, undefined, undefined]);
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })?.winId).toBeUndefined();
  });

  it("plans and previews the start of a turn without saving anything, then saves the result of each action once it is committed", () => {
    const { handler, objectService } = createWorld();
    addCrashingFighter(objectService);
    addUnitOf(objectService, "infantry-2", "infantry", { x: 11, y: 1 }, 50, "foot", 10);
    const plan = handler.plan(startTurnOf(objectService))!;

    const result = handler.preview(plan);

    expect(result.repairAll).toMatchObject({ player: { funds: 5800 } }); // 6000 for its 6 outposts with the airport, less 200 for the infantry
    expect(playerOf(objectService, "player-2").funds).toBe(0);
    expect(unitOf(objectService, "infantry-2")?.health).toBe(50);
    expect(unitOf(objectService, "fighter-2")).toBeDefined();
    expect(handler.commit(result)).toBe(true);
    expect(playerOf(objectService, "player-2").funds).toBe(5800);
    expect(unitOf(objectService, "infantry-2")?.health).toBe(70);
    expect(unitOf(objectService, "fighter-2")).toBeUndefined();
  });

  it("plans nothing for a game in which no player has the order of the turn", () => {
    const { handler, objectService } = createWorld();

    expect(handler.plan(startTurnOf(objectService, 5))).toBeUndefined();
  });
});
