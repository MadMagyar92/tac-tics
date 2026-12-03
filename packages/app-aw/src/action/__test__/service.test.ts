import { AppScope, type EndTurnActionResult, type GameObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../__test__/config";
import { AWDefinitionServiceImpl } from "../../definition/service";
import { AWObjectServiceImpl } from "../../object/service";
import { END_TURN_ACTION, EndTurnActionHandler } from "../end-turn";
import { LOAD_ACTION } from "../load";
import { AWActionServiceImpl } from "../service";

/** An action service on the definitions and objects of the repo's config, with the object service its handlers save to. */
function createWorld() {
  const objectService = new AWObjectServiceImpl(realAppConfig);
  return { service: new AWActionServiceImpl(objectService, new AWDefinitionServiceImpl(realAppConfig)), objectService };
}

/** The game-1 of the repo's config, which has two players. */
const game = (): GameObject => new AWObjectServiceImpl(realAppConfig).load<GameObject>(AppScope.Game, { id: "game-1" })!;

describe("AWActionServiceImpl", () => {
  it("hands the input of an action to the handler of its name to plan, and the plan, which holds the name, to the same handler to preview", () => {
    const { service, objectService } = createWorld();
    const handler = new EndTurnActionHandler(objectService);
    const input = { name: END_TURN_ACTION, game: game() };

    const plan = service.plan(input);

    expect(plan).toEqual(handler.plan(input));
    expect(plan?.name).toBe(END_TURN_ACTION);
    expect(service.preview(plan!)).toEqual(handler.preview(handler.plan(input)!));
  });

  it("executes the plan of an action with the handler of the name it holds, which saves what the action changes", () => {
    const { service, objectService } = createWorld();
    const input = { name: END_TURN_ACTION, game: game() };
    const plan = service.plan(input)!;

    const result = service.execute(plan);

    expect(result).toEqual(service.preview(plan));
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })).toEqual((result as EndTurnActionResult).game);
  });

  it("commits the result of an action with the handler of the name it holds, which saves what the action changes", () => {
    const { service, objectService } = createWorld();
    const input = { name: END_TURN_ACTION, game: game() };
    const result = service.preview(service.plan(input)!)!;

    expect(result.name).toBe(END_TURN_ACTION);
    expect(service.commit(result)).toBe(true);
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })).toEqual((result as EndTurnActionResult).game);
  });

  it("refuses to plan an action that is not carried out on its own, such as a load, or an action of no handler", () => {
    const { service } = createWorld();

    expect(() => service.plan({ name: LOAD_ACTION })).toThrow(`No action handler accepts the action "${LOAD_ACTION}"`);
    expect(() => service.plan({ name: "unknown" })).toThrow('No action handler accepts the action "unknown"');
  });

  it("refuses to preview, commit or execute an action no handler accepts", () => {
    const { service } = createWorld();
    const plan = { name: LOAD_ACTION };

    expect(() => service.preview(plan)).toThrow(`No action handler accepts the action "${LOAD_ACTION}"`);
    expect(() => service.commit({ name: LOAD_ACTION })).toThrow(`No action handler accepts the action "${LOAD_ACTION}"`);
    expect(() => service.execute(plan)).toThrow(`No action handler accepts the action "${LOAD_ACTION}"`);
  });
});
