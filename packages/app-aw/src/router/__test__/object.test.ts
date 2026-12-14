import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { ActionInput, ActionPlan, ActionResult, ActionRoute, ActionService, ObjectInput, ObjectRoute } from "@tac-tics/api";
import {
  AppScope,
  type GameObject,
  type MoveObject,
  type PlayerObject,
  type TerrainObject,
  type UnitObject,
} from "@tac-tics/api-aw";
import { objectRouter } from "@tac-tics/app";
import { realAppConfig } from "../../__test__/config";
import { AWObjectServiceImpl } from "../../object/service";
import { OBJECT_ROUTES } from "../routes";

const games: ObjectRoute = {
  scope: "game",
  children: [
    { scope: "player", children: [] },
    { scope: "unit", children: [{ scope: "move", children: [] }] },
  ],
};

const maps: ObjectRoute = { scope: "map", children: [{ scope: "terrain", children: [] }] };

/** An action named `name` on the objects of `scope`, whose input is the input of its route. */
const actionOn = (name: string, scope: string | undefined): ActionRoute<ObjectInput, ActionInput, ActionResult> => ({ name, scope, arguments: [], getInput: (_objectService, name, input) => ({ name, ...input }) });

/** An action service whose plan of any action, and its result, is the input of the action, and which commits nothing. */
const actionService: ActionService = {
  plan: <I extends ActionInput, P extends ActionPlan>(input: I): P | undefined => input as ActionInput as P,
  preview: <P extends ActionPlan, R extends ActionResult>(plan: P): R => plan as ActionPlan as R,
  commit: () => true,
  execute: <P extends ActionPlan, R extends ActionResult>(plan: P): R => plan as ActionPlan as R,
};

const player = (id: string, gameId: string): PlayerObject => ({ identifier: { id, gameId }, definition: { scope: "player", name: "orange-star" }, order: 5, funds: 0, defeated: false });

/**
 * The objects of the repo's config, whose game-1 on map-1 has player-1, player-2 and unit-1, with a game-2 that has a
 * player-1 of its own, a move-1 of another unit of game-1, and a terrain-018 on another map.
 */
function createObjects() {
  const objects = new AWObjectServiceImpl(realAppConfig);
  objects.save<GameObject>("game", { identifier: { id: "game-2" }, definition: { scope: "game", name: "2-player" }, turn: 0, playerTurn: 0, mapId: "map-1", winId: undefined });
  objects.save<PlayerObject>("player", player("player-1", "game-2"));
  objects.save<MoveObject>("move", { identifier: { id: "move-1", gameId: "game-1", unitId: "unit-9" }, definition: { scope: "move", name: "foot" }, fuel: 1 });
  objects.save<TerrainObject>("terrain", { identifier: { id: "terrain-018", mapId: "map-9" }, definition: { scope: "terrain", name: "sea" }, position: { x: 0, y: 0 } });
  return objects;
}

function createApp(objects = createObjects(), actions: ActionRoute<ObjectInput, ActionInput, ActionResult>[] = []) {
  return express().use("/game", objectRouter(objects, games, actionService, actions, [])).use("/map", objectRouter(objects, maps, actionService, actions, []));
}

const idsOf = (body: { identifier: { id: string } }[]) => body.map(({ identifier }) => identifier.id);

/** The scopes of a tree of routes, as `scope` or `scope > child, child`. */
const scopesOf = ({ scope, children }: ObjectRoute): string => (children.length > 0 ? `${scope} > (${children.map(scopesOf).join(", ")})` : scope);

describe("OBJECT_ROUTES", () => {
  it("puts the players, teams, outposts, units and wins under their game, the deploy of an outpost and the objects of a unit under them, and the terrain under its map", () => {
    expect(OBJECT_ROUTES.map(scopesOf)).toEqual(["game > (player, team, outpost > (deploy), unit > (move, attack, transport, capture, supply, stealth), win)", "map > (terrain)"]);
  });
});

describe("objectRouter", () => {
  describe("a route that is no child", () => {
    it("lists every object of its scope", async () => {
      const res = await request(createApp()).get("/game");
      expect(res.status).toBe(200);
      expect(idsOf(res.body)).toEqual(["game-1", "game-2"]);
    });

    it("gives an object by its id", async () => {
      const objects = createObjects();
      const res = await request(createApp(objects)).get("/game/game-2");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(objects.load<GameObject>("game", { id: "game-2" }));
    });

    it("returns 404 for an unknown id, and for anything under it", async () => {
      for (const path of ["/game/nope", "/game/nope/player", "/game/nope/unit/unit-1/move"]) {
        const res = await request(createApp()).get(path);
        expect(res.status, path).toBe(404);
        expect(res.body, path).toEqual({ error: "Game nope not found" });
      }
    });

    it("gives the objects saved after it was made", async () => {
      const objects = createObjects();
      const app = createApp(objects);
      objects.save<GameObject>("game", { identifier: { id: "game-3" }, definition: { scope: "game", name: "2-player" }, turn: 0, playerTurn: 0, mapId: "map-1", winId: undefined });
      expect(idsOf((await request(app).get("/game")).body)).toEqual(["game-1", "game-2", "game-3"]);
    });
  });

  describe("a child route", () => {
    it("lists the objects of its scope that belong to the object of the path, and none of another", async () => {
      const app = createApp();
      expect((await request(app).get("/game/game-1/player")).body.map(({ identifier }: any) => identifier)).toEqual([
        { id: "player-1", gameId: "game-1" },
        { id: "player-2", gameId: "game-1" },
      ]);
      expect((await request(app).get("/game/game-2/player")).body).toEqual([player("player-1", "game-2")]);
    });

    it("gives the object of an id that belongs to the object of the path", async () => {
      const res = await request(createApp()).get("/game/game-2/player/player-1");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(player("player-1", "game-2"));
    });

    it("returns 404 for an id that belongs to no object of the path, naming the object", async () => {
      const res = await request(createApp()).get("/game/game-2/player/player-2");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Player player-2 not found in game game-2" });
    });

    it("finds the objects of a map by the id of the map", async () => {
      const app = createApp();
      expect((await request(app).get("/map/map-1/terrain/terrain-018")).body.identifier).toEqual({ id: "terrain-018", mapId: "map-1" });
      expect((await request(app).get("/map/map-1/terrain")).body.every(({ identifier }: any) => identifier.mapId === "map-1")).toBe(true);
      expect((await request(app).get("/map/nope/terrain")).body).toEqual({ error: "Map nope not found" });
    });
  });

  describe("the child of a child route", () => {
    it("lists the objects that belong to the object of the path, by the whole of its identifier", async () => {
      const res = await request(createApp()).get("/game/game-1/unit/unit-1/move");
      expect(res.body.map(({ identifier }: any) => identifier)).toEqual([{ id: "move-1", gameId: "game-1", unitId: "unit-1" }]);
    });

    it("gives an object by its id, and returns 404 for an id of the object of another unit", async () => {
      const app = createApp();
      expect((await request(app).get("/game/game-1/unit/unit-1/move/move-1")).body.fuel).toBe(60);
      expect((await request(app).get("/game/game-1/unit/unit-9/move/move-1")).body).toEqual({ error: "Unit unit-9 not found in game game-1" });
      expect((await request(app).get("/game/game-2/unit/unit-1/move")).body).toEqual({ error: "Unit unit-1 not found in game game-2" });
    });
  });

  describe("the actions", () => {
    it("of the scope of a route are under `action` of each of its objects, with the name of the action and the objects of the path as their input", async () => {
      const objects = createObjects();
      const app = createApp(objects, [actionOn("poke", AppScope.Unit), actionOn("ping", AppScope.Game)]);
      const game = objects.load<GameObject>(AppScope.Game, { id: "game-1" });
      const unit = objects.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" });
      expect((await request(app).get("/game/game-1/unit/unit-1/action/poke")).body).toEqual({ name: "poke", game, unit });
      expect((await request(app).post("/game/game-1/action/ping")).body).toEqual({ name: "ping", game });
    });

    it("are not right under an object, where its children are", async () => {
      const app = createApp(createObjects(), [actionOn("poke", AppScope.Unit), actionOn("ping", AppScope.Game)]);
      expect((await request(app).get("/game/game-1/unit/unit-1/poke")).status).toBe(404);
      expect((await request(app).post("/game/game-1/ping")).status).toBe(404);
    });

    it("of another scope, or of no scope, are not under the objects of the route", async () => {
      const app = createApp(createObjects(), [actionOn("poke", AppScope.Unit), actionOn("create", undefined)]);
      expect((await request(app).get("/game/game-1/action/poke")).status).toBe(404);
      expect((await request(app).get("/game/game-1/action/create")).status).toBe(404);
      expect((await request(app).get("/game/action/create")).status).toBe(404);
    });

    it("are not carried out on an object that does not exist", async () => {
      const app = createApp(createObjects(), [actionOn("poke", AppScope.Unit)]);
      expect((await request(app).post("/game/game-1/unit/nope/action/poke")).body).toEqual({ error: "Unit nope not found in game game-1" });
    });
  });

  it("only lets a GET at the objects", async () => {
    const app = createApp();
    for (const path of ["/game", "/game/game-1", "/game/game-1/player", "/game/game-1/unit/unit-1/move/move-1", "/map/map-1/terrain"]) {
      for (const method of ["post", "put", "delete"] as const) {
        expect((await request(app)[method](path)).status, `${method} ${path}`).toBe(404);
      }
    }
  });
});
