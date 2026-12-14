import { afterEach, describe, expect, it, vi } from "vitest";
import { loadGameFromServer } from "../server";

const game = { identifier: { id: "game-1" }, definition: { scope: "game", name: "2-player" }, turn: 0, playerTurn: 0, mapId: "map 1" };
const win = { identifier: { id: "win-1", gameId: "game-1" }, definition: { scope: "win", name: "turns" }, playerId: undefined, teamId: undefined, turn: 100, reason: "end-game" };
const players = [{ identifier: { id: "player-1", gameId: "game-1" }, definition: { scope: "player", name: "orange-star" }, order: 0, funds: 0, defeated: false }];
const teams = [{ identifier: { id: "team-1", gameId: "game-1" }, definition: { scope: "team", name: "2-player" }, playerIds: ["player-1"] }];
const outposts = [{ identifier: { id: "outpost-1", gameId: "game-1" }, definition: { scope: "outpost", name: "city" }, position: { x: 1, y: 0 }, playerId: undefined, deployId: undefined }];
const units = [{ identifier: { id: "unit-1", gameId: "game-1" }, definition: { scope: "unit", name: "tank" }, position: { x: 0, y: 0 } }];
const terrain = [{ identifier: { id: "terrain-1", mapId: "map 1" }, definition: { scope: "terrain", name: "plain" }, position: { x: 0, y: 0 } }];

/** Stands in for `fetch`, answering each URL of `bodies` with its body as JSON, and any other with a 404, and remembers each URL it is given, in order. */
const stubFetch = (bodies: Record<string, unknown>): string[] => {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    urls.push(url);
    return url in bodies ? new Response(JSON.stringify(bodies[url])) : new Response(JSON.stringify({ error: "not found" }), { status: 404 });
  });
  return urls;
};

const bodiesOf = (server: string) => ({
  [`${server}/game/game-1`]: game,
  [`${server}/game/game-1/player`]: players,
  [`${server}/game/game-1/team`]: teams,
  [`${server}/game/game-1/outpost`]: outposts,
  [`${server}/game/game-1/unit`]: units,
  [`${server}/game/game-1/win`]: [],
  [`${server}/map/map%201/terrain`]: terrain,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadGameFromServer", () => {
  it("loads the game, its players, its teams, its outposts, its units and its wins all at once, then the terrain of its map: seven bulk requests in two round trips", async () => {
    const urls = stubFetch(bodiesOf("http://host"));

    const state = await loadGameFromServer("http://host", "game-1");

    expect(state).toEqual({ game, players, teams, terrain, outposts, units, win: undefined });
    expect(urls.slice(0, 6).sort()).toEqual([
      "http://host/game/game-1",
      "http://host/game/game-1/outpost",
      "http://host/game/game-1/player",
      "http://host/game/game-1/team",
      "http://host/game/game-1/unit",
      "http://host/game/game-1/win",
    ]);
    expect(urls.slice(6)).toEqual(["http://host/map/map%201/terrain"]);
  });

  it("gives the win the game names, once it is over", async () => {
    stubFetch({ ...bodiesOf("http://host"), "http://host/game/game-1": { ...game, winId: "win-1" }, "http://host/game/game-1/win": [win] });

    expect((await loadGameFromServer("http://host", "game-1")).win).toEqual(win);
  });

  it("asks the page's own server when it is given no root", async () => {
    const urls = stubFetch(bodiesOf(""));

    await loadGameFromServer("", "game-1");

    expect(urls.every((url) => url.startsWith("/"))).toBe(true);
  });

  it("fails with the status of a response that is not OK, and asks for no terrain of a game it could not load", async () => {
    const urls = stubFetch({});

    await expect(loadGameFromServer("http://host", "nope")).rejects.toThrow("GET http://host/game/nope answered 404");
    expect(urls).not.toContain("http://host/map/map-1/terrain");
    expect(urls).toHaveLength(6);
  });
});
