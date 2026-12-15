import type { ObjectService } from "@tac-tics/api";
import { AppScope, type EndTurnActionInput, type GameObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../../__test__/config";
import { AWDefinitionServiceImpl } from "../../../definition/service";
import { AWObjectServiceImpl } from "../../../object/service";
import { executePlan } from "../../__test__/execute";
import { EndTurnActionHandlerImpl } from "../../end-turn";
import { END_TURN_ACTION, EndTurnActionSubHandlerImpl } from "../end-turn";

/** An end-turn sub handler and an end-turn handler on the definitions and objects of the repo's config, whose game-1 is on the last turn of player-2 of the last day of its 100, with the object service they save to. */
const createRealWorld = () => {
  const objectService = new AWObjectServiceImpl(realAppConfig);
  const game = objectService.load<GameObject>(AppScope.Game, { id: "game-1" })!;
  objectService.save<GameObject>(AppScope.Game, { ...game, turn: 99, playerTurn: 1 });
  return { subHandler: new EndTurnActionSubHandlerImpl(objectService), handler: new EndTurnActionHandlerImpl(objectService, new AWDefinitionServiceImpl(realAppConfig)), objectService };
};

/** The end of the turn of game-1, as it is saved. */
const realEndTurnOf = (objectService: ObjectService): EndTurnActionInput => ({ name: END_TURN_ACTION, game: objectService.load<GameObject>(AppScope.Game, { id: "game-1" })! });

describe("EndTurnActionSubHandlerImpl", () => {
  it("is the handler of the action named end-turn", () => {
    const { subHandler } = createRealWorld();

    expect(subHandler.getName()).toBe("end-turn");
  });

  it("plans the end of the turn the end-turn handler plans, without the loss of turns and the end of the game it leads to", () => {
    const { subHandler, handler, objectService } = createRealWorld();
    const input = realEndTurnOf(objectService);

    const { loseTurns, endGame, ...endTurn } = handler.plan(input)!;

    expect([loseTurns, endGame]).not.toContain(undefined); // the turn moves on to the 101st day
    expect(subHandler.plan(input)).toEqual(endTurn);
  });

  it("moves the game on past its turns max without naming a winner, which only the end-turn handler does", () => {
    const { subHandler, objectService } = createRealWorld();

    const result = executePlan(subHandler, subHandler.plan(realEndTurnOf(objectService))!);

    expect(result).not.toHaveProperty("loseTurns");
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })).toMatchObject({ turn: 100, playerTurn: 0 });
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })?.winId).toBeUndefined();
  });
});
