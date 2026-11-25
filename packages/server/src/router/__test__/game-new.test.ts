import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { type ActionService, type GameObject, type NewGameActionInput, type NewGameActionOutput, type NewGameActionPlan, type NewGameActionResult, Scope } from "@tac-tics/api";
import { NEW_GAME_ACTION, ObjectServiceImpl } from "@tac-tics/app";
import { createStubActionService, realAppConfig } from "../../../test/config";
import { gameRouter, newGameRouter } from "../game";

function createApp(newGameService: ActionService<NewGameActionInput, NewGameActionPlan, NewGameActionResult, NewGameActionOutput>, objectService: ObjectServiceImpl) {
  return express().use("/game", newGameRouter(newGameService, objectService));
}

/** A new-game service that accepts what `accepts` says, gives game-2 as the new game's id, and saves that game on the map to `objects`, if it is given them, when it executes. */
function createStubNewGameService(accepts: (newGame: NewGameActionInput) => boolean = () => true, objects?: ObjectServiceImpl) {
  const asked: NewGameActionInput[] = [];
  const executed: NewGameActionInput[] = [];
  const gameOf = ({ target, mapId }: NewGameActionInput): GameObject => ({ identifier: { id: "game-2" }, definition: target, turn: 0, playerTurn: 0, mapId });
  const service = createStubActionService<NewGameActionInput, NewGameActionPlan, NewGameActionResult, NewGameActionOutput>({
    canPlan(newGame) {
      asked.push(newGame);
      return accepts(newGame);
    },
    execute(newGame) {
      executed.push(newGame);
      objects?.save<GameObject>(Scope.Game, gameOf(newGame));
      return { definition: newGame.definition, game: gameOf(newGame), players: [], outposts: [], units: [], movements: [], offenses: [], transports: [] };
    },
  });
  return { service, asked, executed };
}

function startObjects() {
  return new ObjectServiceImpl(realAppConfig);
}

describe("newGameRouter", () => {
  describe("POST /game", () => {
    it("builds the new game from the game definition and the map named in the body", async () => {
      const { service, asked } = createStubNewGameService();

      await request(createApp(service, startObjects())).post("/game").send({ game: "2-player", mapId: "map-1" });

      expect(asked).toEqual([{ definition: NEW_GAME_ACTION, target: { scope: "game", name: "2-player" }, mapId: "map-1" }]);
    });

    it("executes the new game, and gives the game of the id the service returned", async () => {
      const objects = startObjects();
      const { service, executed } = createStubNewGameService(() => true, objects);

      const res = await request(createApp(service, objects)).post("/game").send({ game: "3-player", mapId: "map-1" });

      expect(res.status).toBe(200);
      expect(executed).toHaveLength(1);
      expect(res.body).toEqual(objects.load<GameObject>(Scope.Game, { id: "game-2" }));
      expect(res.body.definition).toEqual({ scope: "game", name: "3-player" });
    });

    it("leaves saving to the new-game service: it stores no game itself", async () => {
      const objects = startObjects();
      const games = objects.loadAll<GameObject>(Scope.Game);
      const { service } = createStubNewGameService();

      await request(createApp(service, objects)).post("/game").send({ game: "2-player", mapId: "map-1" });

      expect(objects.loadAll<GameObject>(Scope.Game)).toEqual(games);
    });

    it("returns 409 and executes nothing when plan does not accept the new game", async () => {
      const { service, executed } = createStubNewGameService(() => false);
      const res = await request(createApp(service, startObjects())).post("/game").send({ game: "2-player", mapId: "nope" });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "Game 2-player cannot be created on map nope" });
      expect(executed).toEqual([]);
    });

    it("leaves the games to gameRouter: it lists none, and gives none by its id", async () => {
      const { service, asked } = createStubNewGameService();
      const app = createApp(service, startObjects());
      expect((await request(app).get("/game")).status).toBe(404);
      expect((await request(app).get("/game/game-1")).status).toBe(404);
      expect(asked).toEqual([]);
    });

    it("lets gameRouter list the games when mounted beside it", async () => {
      const objects = startObjects();
      const { service } = createStubNewGameService(() => true, objects);
      const app = express().use("/game", gameRouter(objects)).use("/game", newGameRouter(service, objects));

      await request(app).post("/game").send({ game: "2-player", mapId: "map-1" });
      const res = await request(app).get("/game");

      expect(res.body.map(({ identifier }: GameObject) => identifier.id)).toEqual(["game-1", "game-2"]);
    });
  });

  describe("the game to create", () => {
    const missing = { error: 'Expected the name of the game to create as "game"' };

    it.each([
      ["no body", undefined],
      ["an empty body", {}],
      ["an empty name", { game: "", mapId: "map-1" }],
      ["a number", { game: 2, mapId: "map-1" }],
      ["a list", { game: ["2-player"], mapId: "map-1" }],
      ["null", { game: null, mapId: "map-1" }],
    ])("is refused with 400 for %s", async (_name, body) => {
      const { service, asked } = createStubNewGameService();
      const call = request(createApp(service, startObjects())).post("/game");
      const res = await (body === undefined ? call : call.send(body));
      expect(res.status).toBe(400);
      expect(res.body).toEqual(missing);
      expect(asked).toEqual([]);
    });
  });

  describe("the map of the game", () => {
    const missing = { error: 'Expected the id of the map of the game as "mapId"' };

    it.each([
      ["no map", { game: "2-player" }],
      ["an empty id", { game: "2-player", mapId: "" }],
      ["a number", { game: "2-player", mapId: 1 }],
      ["an identifier", { game: "2-player", mapId: { id: "map-1" } }],
    ])("is refused with 400 for %s", async (_name, body) => {
      const { service, asked } = createStubNewGameService();
      const res = await request(createApp(service, startObjects())).post("/game").send(body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual(missing);
      expect(asked).toEqual([]);
    });
  });
});
