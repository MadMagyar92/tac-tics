import { AppScope, type EndTurnActionResult, type GameObject, type TerrainObject, type UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../__test__/config";
import { AWDefinitionServiceImpl } from "../../definition/service";
import { AWObjectServiceImpl } from "../../object/service";
import { LOAD_ACTION } from "../command/load";
import { MOVE_ACTION } from "../command/move";
import { END_TURN_ACTION, EndTurnActionHandlerImpl } from "../end-turn";
import { NEW_MAP_ACTION } from "../new-map";
import { SAVE_ALL_ACTION } from "../sub/save-all";
import { SAVE_GAME_ACTION } from "../passive/save-game";
import { AWActionServiceImpl } from "../service";
import { SHUTDOWN_ACTION } from "../shutdown";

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
    const handler = new EndTurnActionHandlerImpl(objectService, new AWDefinitionServiceImpl(realAppConfig));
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

  it("plans a move with the handler of its name, though a move has no route of its own: the route of each action of a unit plans it first", () => {
    const { service, objectService } = createWorld();
    const unit = objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;
    const terrain = objectService.load<TerrainObject>(AppScope.Terrain, { id: "terrain-034", mapId: "map-1" })!;

    expect(service.plan({ name: MOVE_ACTION, game: game(), unit, targets: [terrain], canEndOnAlly: false })).toMatchObject({ name: MOVE_ACTION, targets: [terrain] });
  });

  it("hands a load to the handler of its name, which refuses to load a unit into one that is not a transporter", () => {
    const { service, objectService } = createWorld();
    const unit = objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;

    expect(service.plan({ name: LOAD_ACTION, game: game(), unit, target: unit })).toBeUndefined();
  });

  it("refuses every action on a game that is over, one with a win, and plans those on a game that goes on, or on no game", () => {
    const { service, objectService } = createWorld();
    const unit = objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;
    const terrain = objectService.load<TerrainObject>(AppScope.Terrain, { id: "terrain-034", mapId: "map-1" })!;
    const over = { ...game(), winId: "win-1" };

    expect(service.plan({ name: END_TURN_ACTION, game: over })).toBeUndefined();
    expect(service.plan({ name: MOVE_ACTION, game: over, unit, targets: [terrain], canEndOnAlly: false })).toBeUndefined();
    expect(service.plan({ name: END_TURN_ACTION, game: game() })).toBeDefined();
    expect(service.plan({ name: NEW_MAP_ACTION, target: { scope: "map", name: "spann-island" } })).toBeDefined();
  });

  it("plans the shutdown with the handler of its name, on no game, and the save of all objects as its sub-action alone, which no handler of the service carries out", () => {
    const { service } = createWorld();

    expect(service.plan({ name: SHUTDOWN_ACTION })).toEqual({ name: SHUTDOWN_ACTION, saveAll: { name: SAVE_ALL_ACTION } });
    expect(() => service.plan({ name: SAVE_ALL_ACTION })).toThrow(`No action handler accepts the action "${SAVE_ALL_ACTION}"`);
  });

  it("plans the save of a game by its id alone, so the game is saved even once it is over, right after the end of the game", () => {
    const { service, objectService } = createWorld();
    objectService.save<GameObject>(AppScope.Game, { ...game(), winId: "win-1" });

    expect(service.plan({ name: SAVE_GAME_ACTION, gameId: "game-1" })).toEqual({ name: SAVE_GAME_ACTION, gameId: "game-1" });
  });

  it("refuses to plan an action of no handler", () => {
    const { service } = createWorld();

    expect(() => service.plan({ name: "unknown" })).toThrow('No action handler accepts the action "unknown"');
  });

  it("refuses to preview, commit or execute an action no handler accepts", () => {
    const { service } = createWorld();
    const plan = { name: "unknown" };

    expect(() => service.preview(plan)).toThrow('No action handler accepts the action "unknown"');
    expect(() => service.commit({ name: "unknown" })).toThrow('No action handler accepts the action "unknown"');
    expect(() => service.execute(plan)).toThrow('No action handler accepts the action "unknown"');
  });
});
