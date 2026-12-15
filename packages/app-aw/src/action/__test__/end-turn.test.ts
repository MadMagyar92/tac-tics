import type { BaseObject, Definition, DefinitionKey, DefinitionService, Id, ObjectService } from "@tac-tics/api";
import type { EndTurnActionInput, GameDefinition, GameObject, PlayerObject, UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { END_TURN_ACTION, EndTurnActionHandlerImpl } from "../end-turn";
import { executePlan } from "./execute";

/** The game definition 2-player, whose turns max is 100. */
const gameDefinition: GameDefinition = { definition: { scope: "game", name: "2-player" }, turnsMax: 100, playersMax: 2, unitsMax: 50, teams: [] };

/**
 * An end-turn handler on an object service that holds `players` and `units`, and no outposts, teams or wins, and a definition service that knows the game definition 2-player alone.
 * It remembers every save, in order, and refuses to save anything but games, units and wins.
 */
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
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "unit" ? units : ["outpost", "team", "win"].includes(scope) ? [] : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load: (scope) => unexpected(`load in the scope "${scope}"`),
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      if (scope === "game") {
        savedGames.push(object as unknown as GameObject);
      } else if (scope === "unit") {
        savedUnits.push(object as unknown as UnitObject);
      } else if (scope !== "win") {
        unexpected(`save in the scope "${scope}"`);
      }
      return object.identifier;
    },
  };

  const definitionService: DefinitionService = {
    loadAll: () => unexpected("loadAll of definitions"),
    get: <D extends Definition>({ scope, name }: DefinitionKey) => (scope === "game" && name === "2-player" ? gameDefinition : undefined) as D | undefined,
  };

  return { handler: new EndTurnActionHandlerImpl(objectService, definitionService), saves, savedGames, savedUnits };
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

describe("EndTurnActionHandlerImpl", () => {
  it("hands the turn to the player with the next order", () => {
    const { handler, savedGames } = createWorld(twoPlayers);

    const result = executePlan(handler, handler.plan(endTurn(3, 0))!);

    expect(result).toEqual({ name: END_TURN_ACTION, game: game(3, 1), units: [], loseTurns: undefined });
    expect(savedGames).toEqual([game(3, 1)]);
  });

  it("moves on to the next turn after the player with the last order, and starts again from the first", () => {
    const { handler, savedGames } = createWorld(twoPlayers);

    const result = executePlan(handler, handler.plan(endTurn(3, 1))!);

    expect(result).toEqual({ name: END_TURN_ACTION, game: game(4, 0), units: [], loseTurns: undefined });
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
    expect(handler.plan(endTurn(0, 0))).toEqual({ name: END_TURN_ACTION, game: game(0, 0), player: player("p2", 1), units: [unit("next", "p2")], loseTurns: undefined });
  });

  it("saves the game, then the units, and no player: ending a turn neither repairs nor supplies anything", () => {
    const { handler, saves } = createWorld(twoPlayers, [unit("u1", "p2"), unit("u2", "p2")]);
    executePlan(handler, handler.plan(endTurn(0, 0))!);
    expect(saves).toEqual(["game", "unit", "unit"]);
  });

  it("previews the game and the units executing saves, and saves nothing", () => {
    const { handler, saves } = createWorld(twoPlayers, [unit("u1", "p2")]);

    expect(handler.preview(handler.plan(endTurn(0, 0))!)).toEqual({ name: END_TURN_ACTION, game: game(0, 1), units: [{ ...unit("u1", "p2"), moved: false, acted: false }], loseTurns: undefined });
    expect(saves).toEqual([]);
  });

  it("carries out the loss of turns once the turn it moves on to reaches the turns max, which names the winner, and the end of the game, which records the win on the next turn", () => {
    const { handler, saves } = createWorld(twoPlayers);
    const win = { identifier: { id: "win-1", gameId: "g1" }, definition: { scope: "win", name: "turns" }, playerId: undefined, teamId: undefined, turn: 100, reason: "lose-turns" };

    const result = executePlan(handler, handler.plan(endTurn(99, 1))!);

    expect(result.loseTurns).toEqual({ name: "lose-turns", game: game(100, 0), win });
    expect(result.endGame).toEqual({ name: "end-game", game: { ...game(100, 0), winId: "win-1" }, win });
    expect(saves).toEqual(["game", "win", "game"]);
  });

  it("carries out no loss of turns before the turns max, nor for a game whose definition is unknown, and still ends its turn", () => {
    const { handler } = createWorld(twoPlayers);
    const unknown = { ...game(99, 1), definition: { scope: "game", name: "unknown" } };

    const result = executePlan(handler, handler.plan({ name: END_TURN_ACTION, game: unknown })!);

    expect(handler.plan(endTurn(98, 1))!.loseTurns).toBeUndefined();
    expect(result.game).toMatchObject({ turn: 100, playerTurn: 0 });
    expect(result.loseTurns).toBeUndefined();
    expect(result.endGame).toBeUndefined();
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
