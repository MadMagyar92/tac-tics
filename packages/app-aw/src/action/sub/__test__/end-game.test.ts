import type { BaseObject, Id, ObjectService } from "@tac-tics/api";
import type { EndGameActionInput, GameObject, WinObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { END_GAME_ACTION, EndGameActionHandlerImpl } from "../end-game";

const game = (): GameObject => ({ identifier: { id: "g1" }, definition: { scope: "game", name: "2-player" }, turn: 3, playerTurn: 0, mapId: "m1", winId: undefined });

/** The win `id` of the game `gameId`, of p1, by the loss of units of the other player. */
const winOf = (id = "win-1", gameId = "g1"): WinObject => ({ identifier: { id, gameId }, definition: { scope: "win", name: "units" }, playerId: "p1", teamId: undefined, turn: 3, reason: "lose-units" });

/** An end-game handler on an object service that remembers the scope of every save, in order, and refuses every other call. */
function createWorld() {
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const saves: string[] = [];
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame: () => unexpected("loadAllFromGame"),
    load: () => unexpected("load"),
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      return object.identifier;
    },
  };
  return { handler: new EndGameActionHandlerImpl(objectService), saves };
}

const endGame = (win: WinObject): EndGameActionInput => ({ name: END_GAME_ACTION, game: game(), win });

describe("END_GAME_ACTION", () => {
  it("is the action named end-game", () => {
    expect(END_GAME_ACTION).toBe("end-game");
  });
});

describe("EndGameActionHandlerImpl", () => {
  it("ends the game with the win a loss names, whatever the turn: it saves the win, then the game, which holds it", () => {
    const { handler, saves } = createWorld();

    const result = executePlan(handler, handler.plan(endGame(winOf()))!);

    expect(result).toEqual({ name: END_GAME_ACTION, game: { ...game(), winId: "win-1" }, win: winOf() });
    expect(saves).toEqual(["win", "game"]);
  });

  it("plans nothing for a loss that names no winner, while the game goes on", () => {
    const { handler } = createWorld();

    expect(handler.plan({ name: END_GAME_ACTION, game: game(), win: undefined })).toBeUndefined();
  });

  it("refuses the win of another game", () => {
    const { handler } = createWorld();

    expect(handler.plan(endGame(winOf("win-1", "g2")))).toBeUndefined();
  });

  it("previews the end, and saves nothing", () => {
    const { handler, saves } = createWorld();
    const plan = handler.plan(endGame(winOf()))!;

    expect(handler.preview(plan)).toEqual(handler.preview(plan));
    expect(saves).toEqual([]);
  });
});
