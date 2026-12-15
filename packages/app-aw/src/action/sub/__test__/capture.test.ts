import type { ObjectService } from "@tac-tics/api";
import { AppScope, type CaptureActionInput, type CaptureObject, type GameObject, type OutpostObject, type PlayerObject, type UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../../__test__/config";
import { AWDefinitionServiceImpl } from "../../../definition/service";
import { AWObjectServiceImpl } from "../../../object/service";
import { executePlan } from "../../__test__/execute";
import { CaptureActionHandlerImpl } from "../../command/capture";
import { CAPTURE_ACTION, CaptureActionSubHandlerImpl } from "../capture";

/** A capture sub handler and a capture handler on the definitions and objects of the repo's config, whose player-2 holds the headquarters outpost-042 and the factory outpost-043, with the object service they save to. */
const createRealWorld = () => {
  const objectService = new AWObjectServiceImpl(realAppConfig);
  const definitionService = new AWDefinitionServiceImpl(realAppConfig);
  return { subHandler: new CaptureActionSubHandlerImpl(objectService, definitionService), handler: new CaptureActionHandlerImpl(objectService, definitionService), objectService };
};

/** The capture of the outpost `outpostId` by an infantry of player-1 added on it, with a capture of 10 left, which this capture completes. */
const realCaptureOf = (objectService: ObjectService, outpostId: string): CaptureActionInput => {
  const target = objectService.load<OutpostObject>(AppScope.Outpost, { id: outpostId, gameId: "game-1" })!;
  const tank = objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;
  const unit = { ...tank, identifier: { id: "infantry-1", gameId: "game-1" }, definition: { scope: "unit", name: "infantry" }, position: target.position, attackIds: [], captureId: "capture-1" };
  objectService.save<UnitObject>(AppScope.Unit, unit);
  objectService.save<CaptureObject>(AppScope.Capture, { identifier: { id: "capture-1", gameId: "game-1", unitId: "infantry-1" }, definition: { scope: "capture", name: "infantry" }, health: 10 });
  return { name: CAPTURE_ACTION, game: objectService.load<GameObject>(AppScope.Game, { id: "game-1" })!, unit, target };
};

const outpostOf = (objectService: ObjectService, id: string) => objectService.load<OutpostObject>(AppScope.Outpost, { id, gameId: "game-1" })!;

describe("CaptureActionSubHandlerImpl", () => {
  it("is the handler of the action named capture", () => {
    const { subHandler } = createRealWorld();

    expect(subHandler.getName()).toBe("capture");
  });

  it("plans the capture the capture handler plans, without the loss of headquarters and the end of the game it leads to", () => {
    const { subHandler, handler, objectService } = createRealWorld();
    const input = realCaptureOf(objectService, "outpost-042");

    const { loseHeadquarters, endGame, ...capture } = handler.plan(input)!;

    expect([loseHeadquarters, endGame]).not.toContain(undefined); // the only headquarters of player-2
    expect(subHandler.plan(input)).toEqual(capture);
  });

  it("completes the capture of a headquarters without defeating its player, which only the capture handler does", () => {
    const { subHandler, objectService } = createRealWorld();

    const result = executePlan(subHandler, subHandler.plan(realCaptureOf(objectService, "outpost-042"))!);

    expect(result).not.toHaveProperty("loseHeadquarters");
    expect(outpostOf(objectService, "outpost-042").playerId).toBe("player-1");
    expect(outpostOf(objectService, "outpost-043").playerId).toBe("player-2"); // a factory of player-2
    expect(objectService.load<PlayerObject>(AppScope.Player, { id: "player-2", gameId: "game-1" })).toMatchObject({ defeated: false });
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })?.winId).toBeUndefined();
  });
});
