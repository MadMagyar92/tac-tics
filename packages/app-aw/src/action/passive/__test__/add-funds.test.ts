import type { BaseObject, Id, ObjectService } from "@tac-tics/api";
import type { AddFundsActionInput, GameObject, OutpostObject, PlayerObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { ADD_FUNDS_ACTION, AddFundsActionHandler } from "../add-funds";

const game = (playerTurn = 1, id = "g1"): GameObject => ({ identifier: { id }, definition: { scope: "game", name: "2-player" }, turn: 0, playerTurn, mapId: "m1" });

const player = (id: string, order: number, funds = 500, gameId = "g1"): PlayerObject => ({ identifier: { id, gameId }, definition: { scope: "player", name: "orange-star" }, order, funds });

const twoPlayers = [player("p1", 0), player("p2", 1)];

/** The outpost `id`, a city held by `playerId`, or by no one when it is `undefined`. */
const outpostOf = (id: string, playerId: string | undefined, gameId = "g1"): OutpostObject => ({
  identifier: { id, gameId },
  definition: { scope: "outpost", name: "city" },
  position: { x: 0, y: 0 },
  playerId,
  deployId: undefined,
});

/** An add-funds handler on an object service that holds `players` and `outposts`. It remembers every player saved, in order. */
function createWorld(players: PlayerObject[] = twoPlayers, outposts: OutpostObject[] = []) {
  const savedPlayers: PlayerObject[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "outpost" ? outposts : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load: () => unexpected("load"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      if (scope !== "player") {
        unexpected(`save in the scope "${scope}"`);
      }
      savedPlayers.push(object as unknown as PlayerObject);
      return object.identifier;
    },
  };

  return { handler: new AddFundsActionHandler(objectService), savedPlayers };
}

/** The funds of the game, on the turn of the player of the order `playerTurn`, the second of two players unless it says otherwise. */
const addFunds = (playerTurn = 1, gameId = "g1"): AddFundsActionInput => ({ name: ADD_FUNDS_ACTION, game: game(playerTurn, gameId) });

describe("ADD_FUNDS_ACTION", () => {
  it("is the action named add-funds", () => {
    expect(ADD_FUNDS_ACTION).toBe("add-funds");
  });
});

describe("AddFundsActionHandler", () => {
  it("adds 1000 to the funds of the player whose turn it is for each outpost they hold, and saves the player", () => {
    const world = createWorld(twoPlayers, [outpostOf("o1", "p2"), outpostOf("o2", "p2"), outpostOf("o3", "p2")]);

    const result = executePlan(world.handler, world.handler.plan(addFunds())!);

    expect(result).toEqual({ name: ADD_FUNDS_ACTION, player: { ...player("p2", 1), funds: 3500 } });
    expect(world.savedPlayers).toEqual([result.player]);
  });

  it("counts only the outposts of the player whose turn it is, not those of other players or of no one", () => {
    const { handler } = createWorld(twoPlayers, [outpostOf("o1", "p2"), outpostOf("o2", "p1"), outpostOf("o3", undefined)]);

    expect(handler.plan(addFunds())?.funds).toBe(1000);
  });

  it("counts only the outposts of the game", () => {
    const { handler } = createWorld(twoPlayers, [outpostOf("o1", "p2"), outpostOf("o2", "p2", "g2")]);

    expect(handler.plan(addFunds())?.funds).toBe(1000);
  });

  it("goes by the order of the turn, not the order the players are held in", () => {
    const { handler } = createWorld(twoPlayers, [outpostOf("o1", "p1"), outpostOf("o2", "p2"), outpostOf("o3", "p2")]);

    const plan = handler.plan(addFunds(0))!;

    expect(plan.player.identifier.id).toBe("p1");
    expect(plan.funds).toBe(1000);
  });

  it("gives a player who holds no outposts nothing", () => {
    const world = createWorld(twoPlayers, [outpostOf("o1", "p1")]);

    const result = executePlan(world.handler, world.handler.plan(addFunds())!);

    expect(result.player.funds).toBe(500);
  });

  it("plans nothing for a game in which no player has the order of the turn", () => {
    const { handler } = createWorld(twoPlayers, [outpostOf("o1", "p2")]);

    expect(handler.plan(addFunds(2))).toBeUndefined();
  });

  it("saves nothing when previewing, and gives the same result for the same plan", () => {
    const world = createWorld(twoPlayers, [outpostOf("o1", "p2")]);
    const plan = world.handler.plan(addFunds())!;

    const first = world.handler.preview(plan);

    expect(world.handler.preview(plan)).toEqual(first);
    expect(world.savedPlayers).toEqual([]);
  });
});
