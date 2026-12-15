import type { BaseObject, Definition, DefinitionKey, DefinitionService, Id, ObjectService } from "@tac-tics/api";
import type { LoseTurnsActionInput, GameDefinition, GameObject, OutpostObject, PlayerObject, TeamObject, WinObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { LOSE_TURNS_ACTION, LoseTurnsActionHandlerImpl } from "../lose-turns";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

/** A game of the definition "2-player", whose turns max is 100, on the turn `turn`. */
const game = (turn = 100, name = "2-player"): GameObject => ({ identifier: { id: "g1" }, definition: key("game", name), turn, playerTurn: 0, mapId: "m1", winId: undefined });

const gameDefinition: GameDefinition = { definition: key("game", "2-player"), turnsMax: 100, playersMax: 2, unitsMax: 50, teams: [] };

const player = (id: string, order: number, defeated = false): PlayerObject => ({ identifier: { id, gameId: "g1" }, definition: key("player", "orange-star"), order, funds: 0, defeated });

const twoPlayers = [player("p1", 0), player("p2", 1)];

/** `count` cities held by `playerId`, or by no one when it is `undefined`, with ids that start with `prefix`. */
const outpostsOf = (count: number, playerId: string | undefined, prefix = playerId ?? "neutral"): OutpostObject[] =>
  Array.from({ length: count }, (_outpost, index) => ({
    identifier: { id: `${prefix}-${index}`, gameId: "g1" },
    definition: key("outpost", "city"),
    position: { x: index, y: 0 },
    playerId,
    deployId: undefined,
  }));

/** The first win of the game, by running out of turns, for `playerId`, or for the team `teamId` in a game of teams, or a draw when both are `undefined`. */
const winOf = (playerId: string | undefined, teamId?: string): WinObject => ({ identifier: { id: "win-1", gameId: "g1" }, definition: key("win", "turns"), playerId, teamId, turn: 100, reason: LOSE_TURNS_ACTION });

/** The teams of a game of teams: p1 and p3 on team-1, and p2 on team-2. */
const teams: TeamObject[] = [
  { identifier: { id: "team-1", gameId: "g1" }, definition: key("team", "2-player"), playerIds: ["p1", "p3"] },
  { identifier: { id: "team-2", gameId: "g1" }, definition: key("team", "2-player"), playerIds: ["p2"] },
];

/**
 * A lose-turns handler on an object service that holds `players`, `outposts` and `teams`, none by default, and no wins, and a definition service that knows the game definition 2-player.
 * It remembers the scope of every save, in order.
 */
function createWorld(players: PlayerObject[], outposts: OutpostObject[], teams: TeamObject[] = []) {
  const definitionService: DefinitionService = {
    get<D extends Definition>({ scope, name }: DefinitionKey): D | undefined {
      return (scope === "game" && name === "2-player" ? gameDefinition : undefined) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const saves: string[] = [];
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "outpost" ? outposts : scope === "team" ? teams : scope === "win" ? [] : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load: () => unexpected("load"),
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      return object.identifier;
    },
  };
  return { handler: new LoseTurnsActionHandlerImpl(objectService, definitionService), saves };
}

const loseTurns = (turn = 100, name = "2-player"): LoseTurnsActionInput => ({ name: LOSE_TURNS_ACTION, game: game(turn, name) });

describe("LOSE_TURNS_ACTION", () => {
  it("is the action named lose-turns", () => {
    expect(LOSE_TURNS_ACTION).toBe("lose-turns");
  });
});

describe("LoseTurnsActionHandlerImpl", () => {
  it("names the player who holds the most outposts the winner once the turn of the game reaches the turns max of its definition, and saves nothing: the end of the game records the win", () => {
    const { handler, saves } = createWorld(twoPlayers, [...outpostsOf(2, "p1"), ...outpostsOf(1, "p2"), ...outpostsOf(3, undefined)]);

    const result = executePlan(handler, handler.plan(loseTurns())!);

    expect(result).toEqual({ name: LOSE_TURNS_ACTION, game: game(), win: winOf("p1") });
    expect(saves).toEqual([]);
  });

  it("names no winner, a draw, when players tie for the most outposts", () => {
    const { handler } = createWorld([...twoPlayers, player("p3", 2)], [...outpostsOf(2, "p1"), ...outpostsOf(2, "p2"), ...outpostsOf(1, "p3")]);

    expect(handler.plan(loseTurns())?.win).toEqual(winOf(undefined));
  });

  it("leaves the defeated players out, whatever they hold", () => {
    const { handler } = createWorld([player("p1", 0), player("p2", 1, true)], [...outpostsOf(1, "p1"), ...outpostsOf(5, "p2")]);

    expect(handler.plan(loseTurns())?.win).toEqual(winOf("p1"));
  });

  it("gives the win to the team whose players hold the most outposts together, in a game of teams", () => {
    const { handler } = createWorld([...twoPlayers, player("p3", 2)], [...outpostsOf(2, "p1"), ...outpostsOf(2, "p3"), ...outpostsOf(3, "p2")], teams);

    expect(handler.plan(loseTurns())?.win).toEqual(winOf(undefined, "team-1"));
  });

  it("names no winner of a game of teams, a draw, when teams tie for the most outposts", () => {
    const { handler } = createWorld([...twoPlayers, player("p3", 2)], [...outpostsOf(2, "p1"), ...outpostsOf(1, "p3"), ...outpostsOf(3, "p2")], teams);

    expect(handler.plan(loseTurns())?.win).toEqual(winOf(undefined));
  });

  it("plans nothing before the turn reaches the turns max, nor for a game whose definition is not known", () => {
    const { handler } = createWorld(twoPlayers, outpostsOf(1, "p1"));

    expect(handler.plan(loseTurns(99))).toBeUndefined();
    expect(handler.plan(loseTurns(100, "unknown"))).toBeUndefined();
  });

  it("previews the loss of turns, and saves nothing", () => {
    const { handler, saves } = createWorld(twoPlayers, outpostsOf(1, "p1"));
    const plan = handler.plan(loseTurns())!;

    expect(handler.preview(plan)).toEqual(handler.preview(plan));
    expect(saves).toEqual([]);
  });
});
