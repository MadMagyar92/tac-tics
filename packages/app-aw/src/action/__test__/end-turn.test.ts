import type { BaseObject, Id, ObjectService } from "@tac-tics/api";
import type { EndTurnActionInput, GameObject, PlayerObject, UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { END_TURN_ACTION, EndTurnActionHandler } from "../end-turn";
import { executePlan } from "./execute";

/** An end-turn handler on an object service that holds `players` and `units`, and nothing else. It remembers every save, in order. */
function createWorld(players: PlayerObject[], units: UnitObject[] = []) {
  const saves: string[] = [];
  const savedGames: GameObject[] = [];
  const savedUnits: UnitObject[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "unit" ? units : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load: (scope) => unexpected(`load in the scope "${scope}"`),
    saveAll: () => unexpected("saveAll"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      if (scope === "game") {
        savedGames.push(object as unknown as GameObject);
      } else if (scope === "unit") {
        savedUnits.push(object as unknown as UnitObject);
      } else {
        unexpected(`save in the scope "${scope}"`);
      }
      return object.identifier;
    },
  };

  return { handler: new EndTurnActionHandler(objectService), saves, savedGames, savedUnits };
}

const game = (turn: number, playerTurn: number, id = "g1"): GameObject => ({
  identifier: { id },
  definition: { scope: "game", name: "2-player" },
  turn,
  playerTurn,
  mapId: "m1",
  winId: undefined,
});

const player = (id: string, order: number, gameId = "g1"): PlayerObject => ({
  identifier: { id, gameId },
  definition: { scope: "player", name: "orange-star" },
  order,
  funds: 0,
  defeated: false,
});

const unit = (id: string, playerId: string, gameId = "g1"): UnitObject => ({
  identifier: { id, gameId },
  definition: { scope: "unit", name: "infantry" },
  position: { x: 0, y: 0 },
  moved: true,
  acted: true,
  health: 50,
  playerId,
  moveId: "move-1",
  attackIds: [],
  transportId: undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId: undefined,
});

const twoPlayers = [player("p1", 0), player("p2", 1)];

const endTurn = (turn: number, playerTurn: number): EndTurnActionInput => ({ name: END_TURN_ACTION, game: game(turn, playerTurn) });

describe("EndTurnActionHandler", () => {
  it("hands the turn to the player with the next order", () => {
    const { handler, savedGames } = createWorld(twoPlayers);

    const result = executePlan(handler, handler.plan(endTurn(3, 0))!);

    expect(result).toEqual({ name: END_TURN_ACTION, game: game(3, 1), units: [] });
    expect(savedGames).toEqual([game(3, 1)]);
  });

  it("moves on to the next turn after the player with the last order, and starts again from the first", () => {
    const { handler, savedGames } = createWorld(twoPlayers);

    const result = executePlan(handler, handler.plan(endTurn(3, 1))!);

    expect(result).toEqual({ name: END_TURN_ACTION, game: game(4, 0), units: [] });
    expect(savedGames).toEqual([game(4, 0)]);
  });

  it("goes by the orders of the players, not the order they are held in, skipping orders no player has", () => {
    const { handler } = createWorld([player("p3", 5), player("p1", 0), player("p2", 2)]);

    expect(handler.preview(handler.plan(endTurn(0, 0))!).game).toMatchObject({ turn: 0, playerTurn: 2 });
    expect(handler.preview(handler.plan(endTurn(0, 2))!).game).toMatchObject({ turn: 0, playerTurn: 5 });
    expect(handler.preview(handler.plan(endTurn(0, 5))!).game).toMatchObject({ turn: 1, playerTurn: 0 });
  });

  it("hands the turn to the player with the next order when no player has the order of the turn", () => {
    const { handler } = createWorld(twoPlayers);

    expect(handler.preview(handler.plan(endTurn(0, -1))!).game).toMatchObject({ turn: 0, playerTurn: 0 });
    expect(handler.preview(handler.plan(endTurn(0, 7))!).game).toMatchObject({ turn: 1, playerTurn: 0 });
  });

  it("moves on to the next turn every time with one player", () => {
    const { handler } = createWorld([player("p1", 0)]);
    expect(handler.preview(handler.plan(endTurn(0, 0))!).game).toMatchObject({ turn: 1, playerTurn: 0 });
  });

  it("only looks at the players of the game", () => {
    const { handler } = createWorld([...twoPlayers, player("elsewhere", 2, "g2")]);
    expect(handler.preview(handler.plan(endTurn(0, 1))!).game).toMatchObject({ turn: 1, playerTurn: 0 });
  });

  it("skips the players who are defeated", () => {
    const { handler } = createWorld([{ ...player("p1", 0), defeated: true }, player("p2", 1), { ...player("p3", 2), defeated: true }]);

    expect(handler.preview(handler.plan(endTurn(0, 1))!).game).toMatchObject({ turn: 1, playerTurn: 1 });
  });

  it("makes the units of the next player ready again: none of them has moved or acted, and nothing else of them changes", () => {
    const { handler, savedUnits } = createWorld(twoPlayers, [unit("u1", "p2"), unit("u2", "p2")]);

    executePlan(handler, handler.plan(endTurn(0, 0))!);

    expect(savedUnits).toEqual([
      { ...unit("u1", "p2"), moved: false, acted: false },
      { ...unit("u2", "p2"), moved: false, acted: false },
    ]);
  });

  it("leaves alone the units of the player whose turn ends, and the units of other games", () => {
    const { handler, savedUnits } = createWorld(twoPlayers, [unit("mine", "p1"), unit("next", "p2"), unit("elsewhere", "p2", "g2")]);

    executePlan(handler, handler.plan(endTurn(0, 0))!);

    expect(savedUnits.map((saved) => saved.identifier.id)).toEqual(["next"]);
  });

  it("plans the next player and their units", () => {
    const { handler } = createWorld(twoPlayers, [unit("mine", "p1"), unit("next", "p2")]);
    expect(handler.plan(endTurn(0, 0))).toEqual({ name: END_TURN_ACTION, game: game(0, 0), player: player("p2", 1), units: [unit("next", "p2")] });
  });

  it("saves the game, then the units, and no player: ending a turn neither repairs nor supplies anything", () => {
    const { handler, saves } = createWorld(twoPlayers, [unit("u1", "p2"), unit("u2", "p2")]);
    executePlan(handler, handler.plan(endTurn(0, 0))!);
    expect(saves).toEqual(["game", "unit", "unit"]);
  });

  it("previews the game and the units executing saves, and saves nothing", () => {
    const { handler, saves } = createWorld(twoPlayers, [unit("u1", "p2")]);

    expect(handler.preview(handler.plan(endTurn(0, 0))!)).toEqual({ name: END_TURN_ACTION, game: game(0, 1), units: [{ ...unit("u1", "p2"), moved: false, acted: false }] });
    expect(saves).toEqual([]);
  });

  it("refuses a game with no players, and saves nothing", () => {
    const { handler, saves } = createWorld([player("elsewhere", 0, "g2")]);

    expect(handler.plan(endTurn(0, 0))).toBeUndefined();
    expect(saves).toEqual([]);
  });

  it("changes nothing it was given", () => {
    const units = [unit("u1", "p2")];
    const { handler } = createWorld(twoPlayers, units);
    const actionInput = endTurn(0, 0);
    const before = JSON.stringify([actionInput, units]);

    executePlan(handler, handler.plan(actionInput)!);

    expect(JSON.stringify([actionInput, units])).toBe(before);
  });
});
