import type { ObjectService } from "@tac-tics/api";
import { AppScope, type CaptureObject, type GameObject, type OutpostObject, type PlayerObject, type SupplyObject, type TransportObject, type UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../__test__/config";
import { AWDefinitionServiceImpl } from "../../definition/service";
import { AWObjectServiceImpl } from "../../object/service";
import { OFF_MAP_POSITION } from "../command/load";
import { END_TURN_ACTION, EndTurnActionHandlerImpl } from "../end-turn";
import { RESIGN_ACTION, ResignActionHandlerImpl } from "../resign";
import { executePlan } from "./execute";

/** A resign handler on the objects of the repo's config, whose game-1 has player-1, who has the turn, and player-2, with five outposts each, and the tank unit-1 of player-1. */
function createWorld() {
  const objectService = new AWObjectServiceImpl(realAppConfig);
  return { handler: new ResignActionHandlerImpl(objectService), objectService };
}

const game = (objectService: ObjectService): GameObject => objectService.load<GameObject>(AppScope.Game, { id: "game-1" })!;

const tank = (objectService: ObjectService): UnitObject => objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;

const resign = (objectService: ObjectService) => ({ name: RESIGN_ACTION, game: game(objectService) });

/** The outposts of game-1 that `playerId` holds, or that no player holds. */
const getOutpostsFromPlayer = (objectService: ObjectService, playerId: string | undefined): OutpostObject[] =>
  [...objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, "game-1").values()].filter((outpost) => outpost.playerId === playerId);

describe("ResignActionHandlerImpl", () => {
  it("plans the resignation of the player who has the turn, on the game, with their units and their outposts", () => {
    const { handler, objectService } = createWorld();

    const plan = handler.plan(resign(objectService))!;

    expect(plan.player.identifier.id).toBe("player-1");
    expect(plan.units).toEqual([tank(objectService)]);
    expect(plan.outposts).toEqual(getOutpostsFromPlayer(objectService, "player-1"));
    expect(plan.outposts).toHaveLength(5);
    expect(plan.game).toEqual(game(objectService));
  });

  it("previews the outposts of the player left to no player, on the game as it is, and changes nothing", () => {
    const { handler, objectService } = createWorld();

    const result = handler.preview(handler.plan(resign(objectService))!);

    expect(result.outposts.map(({ playerId }) => playerId)).toEqual([undefined, undefined, undefined, undefined, undefined]);
    expect(result.game).toEqual(game(objectService));
    expect(objectService.load<PlayerObject>(AppScope.Player, { id: "player-1", gameId: "game-1" })).toBeDefined();
    expect(getOutpostsFromPlayer(objectService, "player-1")).toHaveLength(5);
  });

  it("takes the player and their units out of the game, with the move and attacks of each, leaves their outposts to no player, and leaves the turn as it was", () => {
    const { handler, objectService } = createWorld();

    executePlan(handler, handler.plan(resign(objectService))!);

    expect(objectService.load<PlayerObject>(AppScope.Player, { id: "player-1", gameId: "game-1" })).toBeUndefined();
    expect(objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })).toBeUndefined();
    expect(objectService.loadAllFromGame(AppScope.Move, "game-1").size).toBe(0);
    expect(objectService.loadAllFromGame(AppScope.Attack, "game-1").size).toBe(0);
    expect(getOutpostsFromPlayer(objectService, "player-1")).toEqual([]);
    expect(getOutpostsFromPlayer(objectService, undefined)).toHaveLength(16);
    expect(game(objectService)).toMatchObject({ turn: 0, playerTurn: 0 });
  });

  it("gives the game, whose turn the end of the turn after it passes to the next player", () => {
    const { handler, objectService } = createWorld();
    const endTurnHandler = new EndTurnActionHandlerImpl(objectService, new AWDefinitionServiceImpl(realAppConfig));

    const result = executePlan(handler, handler.plan(resign(objectService))!);
    const endTurn = executePlan(endTurnHandler, endTurnHandler.plan({ name: END_TURN_ACTION, game: result.game })!);

    expect(endTurn.game).toMatchObject({ turn: 0, playerTurn: 1 });
    expect(endTurn.units).toEqual([]);
  });

  it("takes out the capture, the supply and the transport of each unit, and the units the transport holds, which are the player's too", () => {
    const { handler, objectService } = createWorld();
    const reference = { gameId: "game-1", unitId: "unit-1" };
    objectService.save<UnitObject>(AppScope.Unit, { ...tank(objectService), captureId: "capture-1", supplyId: "supply-1", transportId: "transport-1" });
    objectService.save<UnitObject>(AppScope.Unit, { ...tank(objectService), identifier: { id: "unit-2", gameId: "game-1" }, position: OFF_MAP_POSITION, moveId: "move-2", attackIds: [] });
    objectService.save<CaptureObject>(AppScope.Capture, { identifier: { id: "capture-1", ...reference }, definition: { scope: "capture", name: "infantry" }, health: 10 });
    objectService.save<SupplyObject>(AppScope.Supply, { identifier: { id: "supply-1", ...reference }, definition: { scope: "supply", name: "apc" } });
    objectService.save<TransportObject>(AppScope.Transport, { identifier: { id: "transport-1", ...reference }, definition: { scope: "transport", name: "apc" }, unitIds: ["unit-2"] });

    executePlan(handler, handler.plan(resign(objectService))!);

    expect(objectService.loadAllFromGame(AppScope.Unit, "game-1").size).toBe(0);
    expect(objectService.loadAllFromGame(AppScope.Capture, "game-1").size).toBe(0);
    expect(objectService.loadAllFromGame(AppScope.Supply, "game-1").size).toBe(0);
    expect(objectService.loadAllFromGame(AppScope.Transport, "game-1").size).toBe(0);
  });

  it("leaves the units and outposts of the other players as they were", () => {
    const { handler, objectService } = createWorld();
    const other: UnitObject = { ...tank(objectService), identifier: { id: "unit-2", gameId: "game-1" }, playerId: "player-2", moved: true, acted: true };
    objectService.save<UnitObject>(AppScope.Unit, other);

    executePlan(handler, handler.plan(resign(objectService))!);

    expect(objectService.load<UnitObject>(AppScope.Unit, other.identifier)).toEqual(other);
    expect(getOutpostsFromPlayer(objectService, "player-2")).toHaveLength(5);
  });

  it("refuses a game in which no player has the turn, and the last player of a game", () => {
    const { handler, objectService } = createWorld();

    expect(handler.plan({ name: RESIGN_ACTION, game: { ...game(objectService), playerTurn: 5 } })).toBeUndefined();
    objectService.delete<PlayerObject>(AppScope.Player, { id: "player-2", gameId: "game-1" });
    expect(handler.plan(resign(objectService))).toBeUndefined();
  });

  it("refuses a defeated player who has the turn, and the last player of a game the others are defeated in", () => {
    const { handler, objectService } = createWorld();
    const player = (id: string) => objectService.load<PlayerObject>(AppScope.Player, { id, gameId: "game-1" })!;

    objectService.save<PlayerObject>(AppScope.Player, { ...player("player-1"), defeated: true });
    expect(handler.plan(resign(objectService))).toBeUndefined();
    objectService.save<PlayerObject>(AppScope.Player, { ...player("player-1"), defeated: false });
    objectService.save<PlayerObject>(AppScope.Player, { ...player("player-2"), defeated: true });
    expect(handler.plan(resign(objectService))).toBeUndefined();
  });
});
