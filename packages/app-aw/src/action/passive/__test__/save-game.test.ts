import type { ObjectService } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { SAVE_GAME_ACTION, SaveGameActionHandlerImpl } from "../save-game";

/** A save-game handler on an object service that records the id of each game whose objects it writes, and refuses every other call. */
function createWorld() {
  const writes: string[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame: () => unexpected("loadAllFromGame"),
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: (gameId) => {
      writes.push(gameId);
    },
    save: () => unexpected("save"),
    load: () => unexpected("load"),
    delete: () => unexpected("delete"),
  };
  return { handler: new SaveGameActionHandlerImpl(objectService), writes };
}

describe("SAVE_GAME_ACTION", () => {
  it("is the action named save-game", () => {
    expect(SAVE_GAME_ACTION).toBe("save-game");
  });
});

describe("SaveGameActionHandlerImpl", () => {
  it("carries out the action of its name", () => {
    expect(createWorld().handler.getName()).toBe(SAVE_GAME_ACTION);
  });

  it("plans and previews the save by the id of the game, and writes nothing", () => {
    const { handler, writes } = createWorld();
    const plan = handler.plan({ name: SAVE_GAME_ACTION, gameId: "game-1" });

    expect(plan).toEqual({ name: SAVE_GAME_ACTION, gameId: "game-1" });
    expect(handler.preview(plan)).toEqual({ name: SAVE_GAME_ACTION, gameId: "game-1" });
    expect(writes).toEqual([]);
  });

  it("writes the objects of the game once when it is committed, which it always is, and never every object", () => {
    const { handler, writes } = createWorld();

    expect(executePlan(handler, handler.plan({ name: SAVE_GAME_ACTION, gameId: "game-1" }))).toEqual({ name: SAVE_GAME_ACTION, gameId: "game-1" });
    expect(writes).toEqual(["game-1"]);
  });
});
