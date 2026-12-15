import type { ObjectService } from "@tac-tics/api";
import { AppScope, type AttackActionInput, type GameObject, type PlayerObject, type UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../../__test__/config";
import { AWDefinitionServiceImpl } from "../../../definition/service";
import { AWObjectServiceImpl } from "../../../object/service";
import { executePlan } from "../../__test__/execute";
import { AttackActionHandlerImpl } from "../../command/attack";
import { ATTACK_ACTION, AttackActionSubHandlerImpl } from "../attack";

/** An attack sub handler and an attack handler on the definitions and objects of the repo's config, whose tank unit-1 of player-1 is at (3, 2), and whose player-2 has no units, with the object service they save to. */
const createRealWorld = () => {
  const objectService = new AWObjectServiceImpl(realAppConfig);
  const definitionService = new AWDefinitionServiceImpl(realAppConfig);
  return { subHandler: new AttackActionSubHandlerImpl(objectService, definitionService), handler: new AttackActionHandlerImpl(objectService, definitionService), objectService };
};

/** Adds the recon `id` of player-2 beside the tank, at (4, 2), with `health`, and no attacks to counterattack with. */
const addRecon = (objectService: ObjectService, id: string, health: number) => {
  const tank = objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;
  objectService.save<UnitObject>(AppScope.Unit, { ...tank, identifier: { id, gameId: "game-1" }, definition: { scope: "unit", name: "recon" }, playerId: "player-2", position: { x: 4, y: 2 }, health, attackIds: [] });
};

/** The attack of the tank on the unit `targetId`, both as they are saved. */
const realAttackOf = (objectService: ObjectService, targetId: string): AttackActionInput => ({
  name: ATTACK_ACTION,
  game: objectService.load<GameObject>(AppScope.Game, { id: "game-1" })!,
  unit: objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!,
  target: objectService.load<UnitObject>(AppScope.Unit, { id: targetId, gameId: "game-1" })!,
});

describe("AttackActionSubHandlerImpl", () => {
  it("is the handler of the action named attack", () => {
    const { subHandler } = createRealWorld();

    expect(subHandler.getName()).toBe("attack");
  });

  it("plans the attack the attack handler plans, without the loss of units and the end of the game it leads to", () => {
    const { subHandler, handler, objectService } = createRealWorld();
    addRecon(objectService, "recon-2", 30);
    const input = realAttackOf(objectService, "recon-2");

    const { loseUnits, endGame, ...attack } = handler.plan(input)!;

    expect([loseUnits, endGame]).not.toContain(undefined); // the recon is the last unit of player-2
    expect(subHandler.plan(input)).toEqual(attack);
  });

  it("destroys the last unit of a player without defeating them, which only the attack handler does", () => {
    const { subHandler, objectService } = createRealWorld();
    addRecon(objectService, "recon-2", 30);

    const result = executePlan(subHandler, subHandler.plan(realAttackOf(objectService, "recon-2"))!);

    expect(result).not.toHaveProperty("loseUnits");
    expect(objectService.load<UnitObject>(AppScope.Unit, { id: "recon-2", gameId: "game-1" })).toBeUndefined();
    expect(objectService.load<PlayerObject>(AppScope.Player, { id: "player-2", gameId: "game-1" })).toMatchObject({ defeated: false });
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })?.winId).toBeUndefined();
  });
});
