import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { OFF_MAP_POSITION } from "@tac-tics/app";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { addObjects, cleanUp, copyConfig, editObjects, realAppConfig } from "../../test/config";
import { createApp } from "../app";

afterEach(cleanUp);

/** What an object file of the repo's config holds. */
const objectsOf = (scope: string): any[] => JSON.parse(readFileSync(join(dirname(realAppConfig), "object", `${scope}.json`), "utf8"));

const attack = { scope: "action", name: "attack" };

describe("createApp with the repo's config", () => {
  const app = createApp({ appConfigPath: realAppConfig });
  const [game] = objectsOf("game");
  const [orangeStar, blueMoon] = objectsOf("player");
  const [tank] = objectsOf("unit");
  const terrain = objectsOf("terrain");
  const outposts = objectsOf("outpost");

  // GET /game and GET /game/game-1
  describe("games", () => {
    it("lists the games of the object file", async () => {
      const res = await request(app).get("/game");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(objectsOf("game"));
    });

    it("gives a game by its id, with the key of its definition", async () => {
      const res = await request(app).get("/game/game-1");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(game);
      expect(res.body.definition).toEqual({ scope: "game", name: "2-player" });
    });

    it("returns 404 for an unknown game", async () => {
      const res = await request(app).get("/game/nope");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Game nope not found" });
    });

    it("returns 404 for any /game/:gameId/* request when the game does not exist", async () => {
      for (const path of ["player", "player/player-1", "unit", "unit/unit-1", "unit/unit-1/attack", "unit/unit-1/unload", "terrain", "terrain/terrain-017"]) {
        const res = await request(app).get(`/game/nope/${path}`);
        expect(res.status, path).toBe(404);
        expect(res.body, path).toEqual({ error: "Game nope not found" });
      }
    });
  });

  // GET /game/game-1/player and GET /game/game-1/player/player-2
  describe("players", () => {
    it("lists the players of the game", async () => {
      const res = await request(app).get("/game/game-1/player");
      expect(res.status).toBe(200);
      expect(res.body).toEqual([orangeStar, blueMoon]);
    });

    it("gives a player by its id, with the key of its definition", async () => {
      const res = await request(app).get("/game/game-1/player/player-2");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(blueMoon);
      expect(res.body.definition).toEqual({ scope: "player", name: "blue-moon" });
    });

    it("returns 404 for an unknown player", async () => {
      const res = await request(app).get("/game/game-1/player/nope");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Player nope not found in game game-1" });
    });
  });

  // GET /game/game-1/unit and GET /game/game-1/unit/unit-1
  describe("units", () => {
    it("lists the units of the game", async () => {
      const res = await request(app).get("/game/game-1/unit");
      expect(res.status).toBe(200);
      expect(res.body).toEqual([tank]);
    });

    it("gives a unit by its id, with the key of its definition and the ids of its offenses", async () => {
      const res = await request(app).get("/game/game-1/unit/unit-1");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(tank);
      expect(res.body.definition).toEqual({ scope: "unit", name: "tank" });
      expect(res.body.offenseIds).toEqual(["offense-1", "offense-2"]);
    });

    it("returns 404 for an unknown unit", async () => {
      const res = await request(app).get("/game/game-1/unit/nope");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Unit nope not found in game game-1" });
    });
  });

  // GET /game/game-1/terrain, GET /game/game-1/terrain/outpost-026, GET /game/game-1/terrain/terrain-033 and GET /game/game-1/terrain/terrain-149
  describe("terrain", () => {
    it("lists every square of the game: the static terrain of its map, then its outposts", async () => {
      const res = await request(app).get("/game/game-1/terrain");
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(150);
      expect(res.body).toEqual([...terrain, ...outposts]);
      expect(res.body.filter((square: any) => square.definition.name === "sea")).toHaveLength(65);
    });

    it("gives an outpost of the game by its id, with the key of its definition, its position and its player", async () => {
      const res = await request(app).get("/game/game-1/terrain/outpost-026");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(outposts.find((object) => object.identifier.id === "outpost-026"));
      expect(res.body.definition).toEqual({ scope: "outpost", name: "factory" });
      expect(res.body.position).toEqual({ x: 11, y: 1 });
      expect(res.body.playerId).toBe(blueMoon.identifier.id);
    });

    it("gives the static terrain of the map of the game by its id, with the key of its definition and its position", async () => {
      const res = await request(app).get("/game/game-1/terrain/terrain-033");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        identifier: { id: "terrain-033", mapId: "map-1" },
        definition: { scope: "terrain", name: "woods" },
        position: { x: 3, y: 2 },
      });
    });

    it("gives the sea of the map as static terrain, like any other", async () => {
      const res = await request(app).get("/game/game-1/terrain/terrain-149");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        identifier: { id: "terrain-149", mapId: "map-1" },
        definition: { scope: "terrain", name: "sea" },
        position: { x: 14, y: 9 },
      });
    });

    it("returns 404 for an unknown terrain", async () => {
      const res = await request(app).get("/game/game-1/terrain/nope");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Terrain nope not found in game game-1" });
    });
  });

  // GET /game/game-1/unit/unit-1/attack and GET /game/game-1/unit/unit-1/attack/unit-2
  describe("attacks", () => {
    it("lists none when the unit has no one to attack", async () => {
      const res = await request(app).get("/game/game-1/unit/unit-1/attack");
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("returns 404 for an unknown target", async () => {
      const res = await request(app).get("/game/game-1/unit/unit-1/attack/nope");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Unit nope not found in game game-1" });
    });

    it("does not let a unit attack itself", async () => {
      expect((await request(app).get("/game/game-1/unit/unit-1/attack/unit-1")).status).toBe(404);
      expect((await request(app).post("/game/game-1/unit/unit-1/attack/unit-1")).status).toBe(409);
    });

    it("returns 404 for the attacks of an unknown unit", async () => {
      const res = await request(app).get("/game/game-1/unit/nope/attack");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Unit nope not found in game game-1" });
    });
  });

  it("has no routes that change anything but the attack, and the creation of a game, which asks for what to create", async () => {
    for (const path of ["/game", "/game/game-1", "/game/game-1/player", "/game/game-1/terrain", "/game/game-1/unit", "/game/game-1/unit/unit-1", "/game/game-1/unit/unit-1/attack"]) {
      for (const method of ["post", "put", "delete"] as const) {
        const res = await request(app)[method](path).send({});
        expect(res.status, `${method} ${path}`).toBe(method === "post" && path === "/game" ? 400 : 404);
      }
    }
  });
});

describe("createApp with units to attack", () => {
  const unit = (id: string, definition: string, x: number, y: number, playerId = "player-2") => ({
    identifier: { id, gameId: "game-1" },
    definition: { scope: "unit", name: definition },
    position: { x, y },
    moved: false,
    acted: false,
    health: 100,
    playerId,
    movementId: "movement-1",
    offenseIds: [],
    transportId: undefined,
  });

  /** An app on a copy of the repo's config, whose unit file also holds the enemies and the ally. */
  const start = () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [
      unit("enemy-recon", "recon", 4, 2), // next to the tank at (3, 2); the tank cannon does 85 to it, the machine gun 40
      unit("enemy-infantry", "infantry", 3, 3), // next to the tank; only the machine gun can hurt it
      unit("enemy-lander", "lander", 2, 2), // next to the tank; only the cannon can hurt it, and it has 9 rounds
      unit("far-recon", "recon", 10, 10), // out of range
      unit("ally-recon", "recon", 3, 1, "player-1"), // next to the tank, on its side
    ]);
    return { app: createApp({ appConfigPath: appConfig }), directory, appConfig };
  };

  /** The URI of the attacks of the tank: `/game/game-1/unit/unit-1/attack`. With a target, the URI of the attack on it: `/game/game-1/unit/unit-1/attack/enemy-recon`. */
  const attackPath = (targetId?: string) => `/game/game-1/unit/unit-1/attack${targetId ? `/${targetId}` : ""}`;
  const healthOf = async (app: ReturnType<typeof createApp>, id: string) => (await request(app).get(`/game/game-1/unit/${id}`)).body.health;
  const targetsOf = async (app: ReturnType<typeof createApp>) =>
    (await request(app).get(attackPath())).body.map((actionInput: any) => actionInput.target.identifier.id).sort();

  it("lists the attacks the unit can carry out: on the enemies in range that it can damage", async () => {
    const { app } = start();
    const res = await request(app).get(attackPath());
    expect(res.status).toBe(200);
    expect(await targetsOf(app)).toEqual(["enemy-infantry", "enemy-lander", "enemy-recon"]);
    for (const actionInput of res.body) {
      expect(actionInput.definition).toEqual(attack);
      expect(actionInput.game.identifier).toEqual({ id: "game-1" });
      expect(actionInput.unit.identifier).toEqual({ id: "unit-1", gameId: "game-1" });
    }
  });

  it("gives the attack on a target it can carry out", async () => {
    const { app } = start();
    const res = await request(app).get(attackPath("enemy-recon"));
    expect(res.status).toBe(200);
    expect(res.body.definition).toEqual(attack);
    expect(res.body.target.identifier).toEqual({ id: "enemy-recon", gameId: "game-1" });
    expect(res.body.target.health).toBe(100);
  });

  it.each(["far-recon", "ally-recon"])("returns 404 for the attack on %s, which cannot be carried out", async (targetId) => {
    const { app } = start();
    const res = await request(app).get(attackPath(targetId));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: `Unit ${targetId} cannot be attacked by unit unit-1` });
  });

  it.each(["far-recon", "ally-recon"])("returns 409 when asked to carry out the attack on %s", async (targetId) => {
    const { app } = start();
    const res = await request(app).post(attackPath(targetId));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: `Unit ${targetId} cannot be attacked by unit unit-1` });
    expect(await healthOf(app, targetId)).toBe(100);
  });

  it("takes the damage of the first weapon that can hurt the target off its health", async () => {
    const { app } = start();
    const res = await request(app).post(attackPath("enemy-recon"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ definition: attack, target: { identifier: { id: "enemy-recon" }, health: 15 }, offense: { identifier: { id: "offense-1" } } }); // the tank cannon
    expect(await healthOf(app, "enemy-recon")).toBe(15);
  });

  it("falls back to the weapon that can hurt the target when the first cannot", async () => {
    const { app } = start();
    const res = await request(app).post(attackPath("enemy-infantry"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ definition: attack, target: { identifier: { id: "enemy-infantry" }, health: 25 }, offense: { identifier: { id: "offense-2" } } }); // the machine gun
    expect(await healthOf(app, "enemy-infantry")).toBe(25);
  });

  it("removes a unit the damage takes below zero health, taking the whole damage off its health", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...unit("wounded-recon", "recon", 4, 2), health: 30 }]);
    const app = createApp({ appConfigPath: appConfig });
    const res = await request(app).post(attackPath("wounded-recon"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ definition: attack, target: { identifier: { id: "wounded-recon" }, health: -55 }, offense: { identifier: { id: "offense-1" } } });
    expect((await request(app).get("/game/game-1/unit/wounded-recon")).status).toBe(404);
    expect((await request(app).post(attackPath("wounded-recon"))).status).toBe(404);
    const units = (await request(app).get("/game/game-1/unit")).body.map((unit: any) => unit.identifier.id);
    expect(units).not.toContain("wounded-recon");
  });

  it("refuses to move the unit onto an ally", async () => {
    const { app } = start();
    expect((await request(app).post("/game/game-1/unit/unit-1/move/terrain-018")).status).toBe(409); // the ally recon is at (3, 1)
  });

  it("refuses to move the unit onto an enemy", async () => {
    const { app } = start();
    expect((await request(app).post("/game/game-1/unit/unit-1/move/terrain-032")).status).toBe(409); // the enemy lander is at (2, 2)
  });

  it("lists no attacks, and refuses any, once the unit has acted", async () => {
    const { app } = start();
    await request(app).post(attackPath("enemy-recon"));
    expect(await targetsOf(app)).toEqual([]);
    expect((await request(app).post(attackPath("enemy-infantry"))).status).toBe(409);
    expect(await healthOf(app, "enemy-infantry")).toBe(100);
  });

  it("removes a unit the damage brings to exactly zero health", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...unit("wounded-recon", "recon", 4, 2), health: 85 }]); // the tank cannon does 85
    const app = createApp({ appConfigPath: appConfig });
    const res = await request(app).post(attackPath("wounded-recon"));
    expect(res.body).toMatchObject({ definition: attack, target: { identifier: { id: "wounded-recon" }, health: 0 }, offense: { identifier: { id: "offense-1" } } });
    expect((await request(app).get("/game/game-1/unit/wounded-recon")).status).toBe(404);
  });

  it("keeps a unit the damage leaves with 1 health", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...unit("wounded-recon", "recon", 4, 2), health: 86 }]);
    const app = createApp({ appConfigPath: appConfig });
    await request(app).post(attackPath("wounded-recon"));
    expect(await healthOf(app, "wounded-recon")).toBe(1);
  });

  it("marks the attacker as acted, leaving its health as it was, and the other units alone", async () => {
    const { app } = start();
    await request(app).post(attackPath("enemy-recon"));
    expect((await request(app).get("/game/game-1/unit/unit-1")).body.acted).toBe(true);
    expect(await healthOf(app, "unit-1")).toBe(100);
    expect(await healthOf(app, "enemy-infantry")).toBe(100);
    expect(await healthOf(app, "far-recon")).toBe(100);
  });

  it("refuses an attack only a weapon with no ammo left could make", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [unit("enemy-lander", "lander", 2, 2), unit("enemy-recon", "recon", 4, 2)]);
    editObjects(directory, "offense", (offenses) => {
      offenses.find((offense) => offense.identifier.id === "offense-1").ammo = 0; // the cannon
    });
    const app = createApp({ appConfigPath: appConfig });
    // The cannon is empty, and the machine gun cannot hurt a lander.
    expect(await targetsOf(app)).toEqual(["enemy-recon"]);
    expect((await request(app).post(attackPath("enemy-lander"))).status).toBe(409);
    expect(await healthOf(app, "enemy-lander")).toBe(100);
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["game", "offense", "player", "terrain", "unit"].map((scope) => join(directory, "object", `${scope}.json`));
    const before = files.map((file) => readFileSync(file, "utf8"));
    await request(app).post(attackPath("enemy-lander"));
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
  });

  it("starts again from the files, in another app", async () => {
    const { app, appConfig } = start();
    await request(app).post(attackPath("enemy-recon"));
    expect(await healthOf(app, "enemy-recon")).toBe(15);
    expect(await healthOf(createApp({ appConfigPath: appConfig }), "enemy-recon")).toBe(100);
  });
});

describe("createApp with a unit on a city", () => {
  const infantry = {
    identifier: { id: "infantry-1", gameId: "game-1" },
    definition: { scope: "unit", name: "infantry" },
    position: { x: 9, y: 2 }, // outpost-039
    moved: false,
    acted: false,
    health: 100,
    playerId: "player-1",
    movementId: "movement-1",
    offenseIds: [],
    transportId: undefined,
  };

  const start = () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [infantry]);
    return createApp({ appConfigPath: appConfig });
  };

  it("takes a tenth of the unit's health off the city, marks the unit as acted, and refuses a second capture", async () => {
    const app = start();
    const capture = { scope: "action", name: "capture" };

    const first = await request(app).post("/game/game-1/unit/infantry-1/capture");
    expect(first.body).toMatchObject({ definition: capture, unit: { identifier: { id: "infantry-1" }, acted: true }, target: { identifier: { id: "outpost-039" }, health: 10 } });
    expect((await request(app).get("/game/game-1/terrain/outpost-039")).body).toMatchObject({ health: 10 });
    expect((await request(app).get("/game/game-1/unit/infantry-1")).body.acted).toBe(true);
    expect((await request(app).post("/game/game-1/unit/infantry-1/capture")).status).toBe(409);
  });

  it("refuses a unit that cannot capture, or is not on terrain that can be captured", async () => {
    const app = start();
    expect((await request(app).get("/game/game-1/unit/unit-1/capture")).status).toBe(404);
    expect((await request(app).post("/game/game-1/unit/unit-1/capture")).status).toBe(409);
  });

  it("hands the turn to the next player, then to the first of the next turn", async () => {
    const app = start();
    const endTurn = { scope: "action", name: "end-turn" };

    expect((await request(app).get("/game/game-1/end-turn")).body.game).toMatchObject({ turn: 0, playerTurn: 1 });
    expect((await request(app).post("/game/game-1/end-turn")).body).toMatchObject({ definition: endTurn, game: { turn: 0, playerTurn: 1 } });
    expect((await request(app).post("/game/game-1/end-turn")).body).toMatchObject({ definition: endTurn, game: { turn: 1, playerTurn: 0 } });
    expect((await request(app).get("/game/game-1")).body).toMatchObject({ turn: 1, playerTurn: 0 });
  });

  it("makes the units of the player who has the turn next ready again", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...infantry, playerId: "player-2", moved: true, acted: true }]);
    const app = createApp({ appConfigPath: appConfig });

    await request(app).post("/game/game-1/end-turn");

    expect((await request(app).get("/game/game-1/unit/infantry-1")).body).toMatchObject({ moved: false, acted: false });
  });

  it("returns 404 for the end of the turn of an unknown game", async () => {
    expect((await request(start()).post("/game/nope/end-turn")).status).toBe(404);
  });
});

describe("createApp start-up", () => {
  it("fails when the app config does not exist", () => {
    const { directory } = copyConfig();
    expect(() => createApp({ appConfigPath: join(directory, "missing.json") })).toThrow("cannot be parsed");
  });

  it("fails, naming the file, when a definition file is not valid", () => {
    const { directory, appConfig } = copyConfig();
    writeFileSync(join(directory, "definition", "unit.config.json"), "[ not json");
    expect(() => createApp({ appConfigPath: appConfig })).toThrow("unit.config.json cannot be parsed");
  });

  it("fails, naming the file, when an object file holds an object of another scope", () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", objectsOf("game"));
    expect(() => createApp({ appConfigPath: appConfig })).toThrow("unit.json");
  });
});

describe("createApp moving", () => {
  /** The URI of the moves of the tank: `/game/game-1/unit/unit-1/move`. With a terrain, the URI of the move onto it: `/game/game-1/unit/unit-1/move/terrain-034`. */
  const movePath = (terrainId?: string) => `/game/game-1/unit/unit-1/move${terrainId ? `/${terrainId}` : ""}`;

  /** An app on a copy of the repo's config, where the tank is at (3, 2) with 60 fuel; `change` can edit the copy's objects and definitions first. */
  function start(change: (directory: string) => void = () => undefined) {
    const { directory, appConfig } = copyConfig();
    change(directory);
    return { app: createApp({ appConfigPath: appConfig }), directory };
  }

  const tankOf = async (app: ReturnType<typeof createApp>) => (await request(app).get("/game/game-1/unit/unit-1")).body;

  it("lists the terrain next to the unit that it can move onto", async () => {
    const { app } = start();
    const res = await request(app).get(movePath());
    expect(res.status).toBe(200);
    expect(res.body.map((move: any) => move.targets[0].identifier.id)).toEqual(["terrain-018", "terrain-032", "terrain-034", "terrain-048"]);
    expect(res.body[0].definition).toEqual({ scope: "action", name: "move" });
  });

  it("leaves out the terrain the unit's movement cannot enter", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "terrain", (terrain) => {
        terrain.find(({ identifier }) => identifier.id === "terrain-034").definition.name = "mountain"; // a tread has no cost for a mountain
      }),
    );
    const res = await request(app).get(movePath());
    expect(res.body.map((move: any) => move.targets[0].identifier.id)).toEqual(["terrain-018", "terrain-032", "terrain-048"]);
    expect((await request(app).post(movePath("terrain-034"))).status).toBe(409);
  });

  it("previews a move without making it", async () => {
    const { app } = start();
    const res = await request(app).get(movePath("terrain-034"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ unit: { identifier: { id: "unit-1" }, position: { x: 4, y: 2 }, moved: true }, movement: { fuel: 59 } });
    expect((await tankOf(app)).position).toEqual({ x: 3, y: 2 });
    expect((await request(app).post(movePath("terrain-034"))).body.movement.fuel).toBe(59); // the preview spent none of the 60
  });

  it("makes the move: the unit is on the terrain, and the cost of it is off its fuel", async () => {
    const { app } = start();
    const res = await request(app).post(movePath("terrain-034"));
    expect(res.status).toBe(200);
    const tank = await tankOf(app);
    const [movement] = objectsOf("movement");
    expect(res.body).toEqual({ definition: { scope: "action", name: "move" }, unit: tank, movement: { ...movement, fuel: 59 }, interrupted: false });
    expect(tank.position).toEqual({ x: 4, y: 2 });
    expect(tank.moved).toBe(true);
    expect(tank.health).toBe(100);
  });

  it("lists no moves, and refuses any, once the unit has acted", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "unit", (units) => {
        units[0].acted = true;
      }),
    );
    expect((await request(app).get(movePath())).body).toEqual([]);
    expect((await request(app).post(movePath("terrain-034"))).status).toBe(409);
    expect((await tankOf(app)).position).toEqual({ x: 3, y: 2 });
  });

  it("lists no moves, and refuses any, once the unit has moved", async () => {
    const { app } = start();
    await request(app).post(movePath("terrain-034"));
    expect((await request(app).get(movePath())).body).toEqual([]);
    expect((await request(app).post(movePath("terrain-049"))).status).toBe(409);
    expect((await tankOf(app)).position).toEqual({ x: 4, y: 2 });
  });

  it("leaves out the sea of the map, which the unit's movement cannot enter", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "unit", (units) => {
        units[0].position = { x: 1, y: 2 }; // the sea is at (1, 1) and (0, 2)
      }),
    );
    const res = await request(app).get(movePath());
    expect(res.body.map((move: any) => move.targets[0].identifier.id)).toEqual(["terrain-032", "outpost-046"]);
    expect((await request(app).get(movePath("terrain-030"))).status).toBe(404);
    expect((await request(app).post(movePath("terrain-030"))).status).toBe(409);
  });

  it("refuses a terrain that is not next to the unit", async () => {
    const { app } = start();
    const post = await request(app).post(movePath("terrain-017"));
    expect(post.status).toBe(409);
    expect(post.body).toEqual({ error: "Unit unit-1 cannot move onto terrain terrain-017" });
    expect((await request(app).get(movePath("terrain-017"))).status).toBe(404);
    expect((await tankOf(app)).position).toEqual({ x: 3, y: 2 });
  });

  it("refuses to move a unit with no fuel left", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "movement", (movements) => {
        movements[0].fuel = 0;
      }),
    );
    expect((await request(app).post(movePath("terrain-034"))).status).toBe(409);
    expect((await request(app).get(movePath())).body).toEqual([]);
  });

  it("returns 404 for a terrain that is not in the game, and for a unit that is not", async () => {
    const { app } = start();
    const terrain = await request(app).post(movePath("nope"));
    expect(terrain.status).toBe(404);
    expect(terrain.body).toEqual({ error: "Terrain nope not found in game game-1" });
    expect((await request(app).get("/game/game-1/unit/nope/move")).status).toBe(404);
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const file = join(directory, "object", "unit.json");
    const before = readFileSync(file, "utf8");
    await request(app).post(movePath("terrain-034"));
    expect(readFileSync(file, "utf8")).toBe(before);
  });
});

describe("createApp deploying", () => {
  /** The URI of the deploy onto an outpost: `/game/game-1/deploy/outpost-076`. The unit to deploy goes in the body, or in the query when previewing: `?unit=infantry`. */
  const deployPath = (outpostId: string) => `/game/game-1/deploy/${outpostId}`;
  const everyone = (app: ReturnType<typeof createApp>) => request(app).get("/game/game-1/unit").then((res) => res.body.map((unit: any) => unit.identifier.id));
  const fundsOf = async (app: ReturnType<typeof createApp>, id = "player-1") => (await request(app).get(`/game/game-1/player/${id}`)).body.funds;

  /**
   * An app on a copy of the repo's config where player-1 has `funds`. On Spann Island, outpost-076 at (1, 5) and
   * outpost-091 at (1, 6) are factories of player-1, and outpost-026 at (11, 1) is a factory of player-2.
   */
  function start(funds = 10000, change: (directory: string) => void = () => undefined) {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "player", (players) => {
      players[0].funds = funds;
    });
    change(directory);
    return { app: createApp({ appConfigPath: appConfig }), directory };
  }

  it("deploys a new unit on the outpost, for the player whose turn it is", async () => {
    const { app } = start();
    const res = await request(app).post(deployPath("outpost-076")).send({ unit: "infantry" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      identifier: { id: "unit-2", gameId: "game-1" },
      definition: { scope: "unit", name: "infantry" },
      position: { x: 1, y: 5 },
      moved: false,
      acted: false,
      health: 100,
      playerId: "player-1",
      movementId: "movement-1",
      offenseIds: ["offense-1"],
      transportId: undefined,
    });
  });

  it("deploys a transporter with a transport of its own, which a unit can load into", async () => {
    const { app } = start();
    const transporter = await request(app).post(deployPath("outpost-076")).send({ unit: "apc" });
    const rider = await request(app).post(deployPath("outpost-091")).send({ unit: "infantry" });
    expect(transporter.body).toMatchObject({ identifier: { id: "unit-2" }, transportId: "transport-1" });

    const res = await request(app).get(`/game/game-1/unit/${rider.body.identifier.id}/move/outpost-076`);

    expect(res.status).toBe(200);
    expect(res.body.transport).toEqual({ identifier: { id: "transport-1", gameId: "game-1", unitId: "unit-2" }, definition: { scope: "transport", name: "apc" }, unitIds: ["unit-3"] });
  });

  it("saves the new unit and the funds", async () => {
    const { app } = start();
    await request(app).post(deployPath("outpost-076")).send({ unit: "infantry" });
    expect(await everyone(app)).toEqual(["unit-1", "unit-2"]);
    expect((await request(app).get("/game/game-1/unit/unit-2")).body.position).toEqual({ x: 1, y: 5 });
    expect(await fundsOf(app)).toBe(9000);
    expect(await fundsOf(app, "player-2")).toBe(0);
  });

  it("deploys for the player whose turn it is, whichever that is, and takes the cost off their funds", async () => {
    const { app } = start(10000, (directory) => {
      editObjects(directory, "game", (games) => {
        games[0].playerTurn = 1;
      });
      editObjects(directory, "player", (players) => {
        players[1].funds = 5000;
      });
    });
    const res = await request(app).post(deployPath("outpost-026")).send({ unit: "infantry" });
    expect(res.status).toBe(200);
    expect(res.body.playerId).toBe("player-2");
    expect(await fundsOf(app, "player-2")).toBe(4000);
    expect(await fundsOf(app)).toBe(10000);
  });

  it("refuses to deploy when no player has the turn", async () => {
    const { app } = start(10000, (directory) =>
      editObjects(directory, "game", (games) => {
        games[0].playerTurn = 5;
      }),
    );
    const post = await request(app).post(deployPath("outpost-076")).send({ unit: "infantry" });
    expect(post.status).toBe(409);
    expect(post.body).toEqual({ error: "Unit infantry cannot be deployed on outpost outpost-076" });
    expect((await request(app).get(`${deployPath("outpost-076")}?unit=infantry`)).status).toBe(404);
    expect(await everyone(app)).toEqual(["unit-1"]);
  });

  it("previews a deploy without making it", async () => {
    const { app } = start();
    const res = await request(app).get(`${deployPath("outpost-076")}?unit=infantry`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ unit: { identifier: { id: "unit-2" }, definition: { scope: "unit", name: "infantry" } }, player: { identifier: { id: "player-1" }, funds: 9000 } });
    expect(await everyone(app)).toEqual(["unit-1"]);
    expect(await fundsOf(app)).toBe(10000);
  });

  it("deploys a unit that can move, and attack with the offenses it was given", async () => {
    const { app } = start(10000, (directory) =>
      addObjects(directory, "unit", [
        {
          identifier: { id: "enemy-infantry", gameId: "game-1" },
          definition: { scope: "unit", name: "infantry" },
          position: { x: 2, y: 4 },
          moved: false,
          acted: false,
          health: 100,
          playerId: "player-2",
          movementId: "movement-1",
          offenseIds: [],
          transportId: undefined,
        },
      ]),
    );
    await request(app).post(deployPath("outpost-076")).send({ unit: "infantry" });

    const move = await request(app).post("/game/game-1/unit/unit-2/move/terrain-078");
    expect(move.status).toBe(409); // two squares away
    expect((await request(app).post("/game/game-1/unit/unit-2/move/terrain-061")).status).toBe(200); // (1, 4) is next to (1, 5)

    const attack = await request(app).post("/game/game-1/unit/unit-2/attack/enemy-infantry");
    expect(attack.status).toBe(200); // (2, 4) is next to (1, 4)
    expect((await request(app).get("/game/game-1/unit/enemy-infantry")).body.health).toBe(45); // the rifle: 55
  });

  it("deploys one unit after another with the next id, until the funds run out", async () => {
    const { app } = start(1500);
    const first = await request(app).post(deployPath("outpost-076")).send({ unit: "infantry" });
    expect(first.body.identifier.id).toBe("unit-2");
    expect(await fundsOf(app)).toBe(500);
    const second = await request(app).post(deployPath("outpost-091")).send({ unit: "infantry" });
    expect(second.status).toBe(409);
    expect(await everyone(app)).toEqual(["unit-1", "unit-2"]);
  });

  it("refuses a second unit on the same outpost", async () => {
    const { app } = start();
    expect((await request(app).post(deployPath("outpost-076")).send({ unit: "infantry" })).status).toBe(200);
    const again = await request(app).post(deployPath("outpost-076")).send({ unit: "infantry" });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: "Unit infantry cannot be deployed on outpost outpost-076" });
    expect(await fundsOf(app)).toBe(9000);
  });

  it.each([
    ["an outpost nobody controls", "outpost-039", "infantry", 10000],
    ["an outpost another player controls", "outpost-026", "infantry", 10000],
    ["a unit the player cannot afford", "outpost-076", "infantry", 999],
    ["a unit that is not defined", "outpost-076", "ghost", 10000],
  ])("refuses to deploy on %s", async (_reason, outpostId, unit, funds) => {
    const { app } = start(funds);
    const res = await request(app).post(deployPath(outpostId)).send({ unit });
    expect(res.status).toBe(409);
    expect(await everyone(app)).toEqual(["unit-1"]);
    expect(await fundsOf(app)).toBe(funds);
  });

  it.each([
    ["the static terrain of the map", "terrain-032"],
    ["the sea of the map", "terrain-001"],
  ])("returns 404 for %s, which is no outpost", async (_reason, terrainId) => {
    const { app } = start();
    const res = await request(app).post(deployPath(terrainId)).send({ unit: "infantry" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: `Outpost ${terrainId} not found in game game-1` });
    expect(await everyone(app)).toEqual(["unit-1"]);
  });

  it("asks for the name of the unit, and for an outpost that is in the game", async () => {
    const { app } = start();
    const unnamed = await request(app).post(deployPath("outpost-076")).send({});
    expect(unnamed.status).toBe(400);
    expect(unnamed.body).toEqual({ error: 'Expected the name of the unit to deploy as "unit"' });
    const unknown = await request(app).post(deployPath("nope")).send({ unit: "infantry" });
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: "Outpost nope not found in game game-1" });
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["unit", "offense", "player"].map((scope) => join(directory, "object", `${scope}.json`));
    const before = files.map((file) => readFileSync(file, "utf8"));
    await request(app).post(deployPath("outpost-076")).send({ unit: "tank" });
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
  });
});

describe("createApp loading and unloading", () => {
  const move = { scope: "action", name: "move" };
  const unload = { scope: "action", name: "unload" };

  /** A unit of player-1 of the kind `definition` at (`x`, `y`), as the object file holds it. */
  const unit = (id: string, definition: string, x: number, y: number) => ({
    identifier: { id, gameId: "game-1" },
    definition: { scope: "unit", name: definition },
    position: { x, y },
    moved: false,
    acted: false,
    health: 100,
    playerId: "player-1",
    movementId: "movement-1",
    offenseIds: [],
    transportId: undefined,
  });

  /** The movement of the unit `unitId`, as the object file holds it. */
  const movement = (unitId: string, name: string, fuel: number) => ({
    identifier: { id: "movement-1", gameId: "game-1", unitId },
    definition: { scope: "movement", name },
    fuel,
  });

  /** The apc, holding its transport, as the object file holds it. */
  const apc = () => ({ ...unit("apc-1", "apc", 2, 4), transportId: "transport-1" });

  /** The transport of the apc, holding the units `unitIds`. */
  const transport = (unitIds: string[]) => ({ identifier: { id: "transport-1", gameId: "game-1", unitId: "apc-1" }, definition: { scope: "transport", name: "apc" }, unitIds });

  /**
   * An app on a copy of the repo's config where, on Spann Island, an apc with an empty transport is on the plain terrain-062 at (2, 4), with an
   * infantry next to it on the plain terrain-061 at (1, 4), another on the city outpost-047 at (2, 3), and a recon on the road terrain-077 at (2, 5).
   */
  function start() {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [apc(), unit("infantry-1", "infantry", 1, 4), unit("infantry-2", "infantry", 2, 3), unit("recon-1", "recon", 2, 5)]);
    addObjects(directory, "transport", [transport([])]);
    addObjects(directory, "movement", [movement("apc-1", "tread", 70), movement("infantry-1", "foot", 99), movement("infantry-2", "foot", 99), movement("recon-1", "tire", 80)]);
    return { app: createApp({ appConfigPath: appConfig }), directory };
  }

  const unitOf = async (app: ReturnType<typeof createApp>, id: string) => (await request(app).get(`/game/game-1/unit/${id}`)).body;
  const movesOf = async (app: ReturnType<typeof createApp>, id: string) => (await request(app).get(`/game/game-1/unit/${id}/move`)).body;
  const unloadsOf = async (app: ReturnType<typeof createApp>, id: string) =>
    (await request(app).get(`/game/game-1/unit/${id}/unload`)).body.map((input: any) => `${input.target.identifier.id} onto ${input.terrain.identifier.id}`).sort();
  const loadInto = (app: ReturnType<typeof createApp>) => request(app).post("/game/game-1/unit/infantry-1/move/terrain-062");

  it("lists the move onto the transporter's square among the moves of a unit the transporter can load", async () => {
    expect((await movesOf(start().app, "infantry-1")).map((input: any) => input.targets[0].identifier.id)).toContain("terrain-062");
  });

  it("previews a move onto the transporter without making it: the unit off the map, and the transporter's transport holding the unit", async () => {
    const { app } = start();

    const res = await request(app).get("/game/game-1/unit/infantry-1/move/terrain-062");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ unit: { position: OFF_MAP_POSITION, moved: true }, interrupted: false, transport: transport(["infantry-1"]) });
    expect(await unitOf(app, "infantry-1")).toEqual(unit("infantry-1", "infantry", 1, 4));
    expect(await movesOf(app, "infantry-1")).not.toEqual([]);
  });

  it("loads the unit by moving it onto the transporter: it spends the fuel, is off the map as moved, and is held by the transporter's transport", async () => {
    const { app } = start();

    const res = await loadInto(app);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ definition: move, unit: { position: OFF_MAP_POSITION, moved: true }, movement: { fuel: 98 }, interrupted: false, transport: transport(["infantry-1"]) });
    expect(await unitOf(app, "infantry-1")).toMatchObject({ position: OFF_MAP_POSITION, moved: true });
    expect(await unitOf(app, "apc-1")).toEqual(apc());
    expect(await unloadsOf(app, "apc-1")).toContain("infantry-1 onto terrain-061");
  });

  it("has no load route of its own: a unit loads by moving", async () => {
    expect((await request(start().app).get("/game/game-1/unit/infantry-1/load")).status).toBe(404);
  });

  it("refuses a move onto a transporter whose transport definition does not allow the unit, and onto one that holds the most it can", async () => {
    const { app } = start();
    expect((await request(app).get("/game/game-1/unit/recon-1/move/terrain-062")).status).toBe(404);
    expect((await request(app).get("/game/game-1/unit/infantry-2/move/terrain-062")).status).toBe(200);

    await loadInto(app);

    expect((await request(app).get("/game/game-1/unit/infantry-2/move/terrain-062")).status).toBe(404);
    expect((await request(app).post("/game/game-1/unit/infantry-2/move/terrain-062")).status).toBe(409);
  });

  it("keeps a loaded unit from moving, even on its player's next turn, and off the map while the transporter moves, leaving the square it loaded on free", async () => {
    const { app } = start();
    await loadInto(app);
    await request(app).post("/game/game-1/unit/apc-1/move/terrain-063");
    await request(app).post("/game/game-1/end-turn");
    await request(app).post("/game/game-1/end-turn");

    expect(await unitOf(app, "infantry-1")).toMatchObject({ position: OFF_MAP_POSITION, moved: false, acted: false });
    expect(await unitOf(app, "apc-1")).toMatchObject({ position: { x: 3, y: 4 } });
    expect(await movesOf(app, "infantry-1")).toEqual([]);
    expect((await request(app).get("/game/game-1/unit/recon-1/move/terrain-062")).status).toBe(200);
  });

  it("lets the transporter move with the unit, then unload it next to where the transporter is, as moved and acted, no longer held", async () => {
    const { app } = start();
    await loadInto(app);
    expect((await request(app).post("/game/game-1/unit/apc-1/move/terrain-063")).status).toBe(200); // the road at (3, 4)

    expect(await unloadsOf(app, "apc-1")).toEqual(["infantry-1 onto terrain-048", "infantry-1 onto terrain-062", "infantry-1 onto terrain-064", "infantry-1 onto terrain-078"]);
    const res = await request(app).post("/game/game-1/unit/apc-1/unload/infantry-1/terrain-064");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      definition: unload,
      unit: { identifier: { id: "apc-1" }, position: { x: 3, y: 4 }, acted: true },
      target: { identifier: { id: "infantry-1" }, position: { x: 4, y: 4 }, moved: true, acted: true },
      transport: transport([]),
    });
    await request(app).post("/game/game-1/end-turn");
    await request(app).post("/game/game-1/end-turn");
    expect(await movesOf(app, "infantry-1")).not.toEqual([]);
  });

  it("previews an unload without making it", async () => {
    const { app } = start();
    await loadInto(app);

    const res = await request(app).get("/game/game-1/unit/apc-1/unload/infantry-1/terrain-061");

    expect(res.status).toBe(200);
    expect(res.body.target).toMatchObject({ position: { x: 1, y: 4 }, moved: true, acted: true });
    expect(await unloadsOf(app, "apc-1")).toContain("infantry-1 onto terrain-061");
  });

  it("lets the transporter unload once a turn, after which neither it nor the unloaded unit can move", async () => {
    const { app } = start();
    await loadInto(app);
    expect((await request(app).post("/game/game-1/unit/apc-1/unload/infantry-1/terrain-061")).status).toBe(200);

    expect(await unloadsOf(app, "apc-1")).toEqual([]);
    expect(await movesOf(app, "apc-1")).toEqual([]);
    expect(await movesOf(app, "infantry-1")).toEqual([]);
  });

  it("refuses to unload a unit the transporter does not hold, and returns 404 for an unknown unit or terrain", async () => {
    const { app } = start();
    expect((await request(app).get("/game/game-1/unit/apc-1/unload/infantry-1/terrain-063")).status).toBe(404);
    expect((await request(app).post("/game/game-1/unit/apc-1/unload/infantry-1/terrain-063")).status).toBe(409);
    expect((await request(app).get("/game/game-1/unit/apc-1/unload/nope/terrain-063")).body).toEqual({ error: "Unit nope not found in game game-1" });
    expect((await request(app).get("/game/game-1/unit/apc-1/unload/infantry-1/nope")).body).toEqual({ error: "Terrain nope not found in game game-1" });
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["unit", "movement", "transport"].map((scope) => join(directory, "object", `${scope}.json`));
    const before = files.map((file) => readFileSync(file, "utf8"));
    await loadInto(app);
    await request(app).post("/game/game-1/unit/apc-1/unload/infantry-1/terrain-061");
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
  });
});

describe("createApp creating maps and games", () => {
  /** The map definition of `name` in the repo's config. */
  const mapDefinitionOf = (name: string): any => JSON.parse(readFileSync(join(dirname(realAppConfig), "definition", "map.config.json"), "utf8")).find((map: any) => map.definition.name === name);
  const squaresOf = (app: ReturnType<typeof createApp>, gameId: string) => request(app).get(`/game/${gameId}/terrain`).then((res) => res.body);
  const withoutId = ({ identifier: _identifier, ...rest }: any) => rest;
  const byPosition = (a: any, b: any) => a.position.y - b.position.y || a.position.x - b.position.x;

  /** An app on a copy of the repo's config, whose only map is map-1, of Spann Island, and whose only game is game-1, on it. */
  function start() {
    const { directory, appConfig } = copyConfig();
    return { app: createApp({ appConfigPath: appConfig }), directory };
  }

  // POST /map
  describe("maps", () => {
    it("gives back the map that already exists for a map definition, and creates no terrain for it", async () => {
      const { app } = start();
      const before = await squaresOf(app, "game-1");

      const res = await request(app).post("/map").send({ map: "spann-island" });

      expect(res.status).toBe(200);
      expect(res.body).toEqual(objectsOf("map")[0]);
      expect(await squaresOf(app, "game-1")).toEqual(before);
    });

    it("creates the map of a map definition that has none, with the next id, and gives back that map from then on", async () => {
      const { app } = start();

      const res = await request(app).post("/map").send({ map: "the-circle" });
      const again = await request(app).post("/map").send({ map: "the-circle" });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ identifier: { id: "map-2" }, definition: { scope: "map", name: "the-circle" } });
      expect(again.body).toEqual(res.body);
    });

    it("covers every square of a new map once, with its static terrain or else the outposts of a game on it", async () => {
      const { app } = start();
      const { size } = mapDefinitionOf("the-circle");
      await request(app).post("/map").send({ map: "the-circle" });
      const game = await request(app).post("/game").send({ game: "2-player", mapId: "map-2" });

      const squares = await squaresOf(app, game.body.identifier.id);

      expect(squares).toHaveLength(size.x * size.y);
      expect(new Set(squares.map(({ position: { x, y } }: any) => `${x},${y}`)).size).toBe(size.x * size.y);
    });

    it("lays the terrain the map definition lists, and the default terrain everywhere else", async () => {
      const { app } = start();
      const { defaultTerrain, terrain } = mapDefinitionOf("the-circle");
      await request(app).post("/map").send({ map: "the-circle" });
      const game = await request(app).post("/game").send({ game: "2-player", mapId: "map-2" });

      const squares = (await squaresOf(app, game.body.identifier.id)).filter((square: any) => square.definition.scope === "terrain");

      for (const square of squares) {
        const listed = terrain.find(({ positions }: any) => positions.some(({ x, y }: any) => x === square.position.x && y === square.position.y));
        expect(square.definition, JSON.stringify(square.position)).toEqual(listed?.definition ?? defaultTerrain);
      }
    });

    it("asks for the name of the map, and refuses one that is not defined", async () => {
      const { app } = start();
      const unnamed = await request(app).post("/map").send({});
      expect(unnamed.status).toBe(400);
      expect(unnamed.body).toEqual({ error: 'Expected the name of the map to create as "map"' });
      const unknown = await request(app).post("/map").send({ map: "nope" });
      expect(unknown.status).toBe(409);
      expect(unknown.body).toEqual({ error: "Map nope cannot be created" });
    });
  });

  // POST /game
  describe("games", () => {
    it("creates a game of the game definition on the map, at the first turn of its first player, with the next id", async () => {
      const { app } = start();

      const res = await request(app).post("/game").send({ game: "2-player", mapId: "map-1" });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ identifier: { id: "game-2" }, definition: { scope: "game", name: "2-player" }, turn: 0, playerTurn: 0, mapId: "map-1" });
      expect((await request(app).get("/game/game-2")).body).toEqual(res.body);
    });

    it("gives the game the players of its map, in the order they first hold an outpost, with no funds", async () => {
      const { app } = start();
      await request(app).post("/game").send({ game: "2-player", mapId: "map-1" });

      const res = await request(app).get("/game/game-2/player");

      expect(res.body).toEqual(objectsOf("player").map((player) => ({ ...player, identifier: { ...player.identifier, gameId: "game-2" } })));
    });

    it("gives the game the outposts of its map, held by its players, on the static terrain of the map", async () => {
      const { app } = start();
      await request(app).post("/game").send({ game: "2-player", mapId: "map-1" });

      const squares = await squaresOf(app, "game-2");

      expect(squares.filter((square: any) => square.definition.scope === "terrain")).toEqual(objectsOf("terrain"));
      expect(squares.filter((square: any) => square.definition.scope === "outpost").map(withoutId).sort(byPosition)).toEqual(objectsOf("outpost").map(withoutId).sort(byPosition));
    });

    it("places the units of its map for their players, each with the movement, offenses and transport of its kind", async () => {
      const { app } = start();
      await request(app).post("/map").send({ map: "wrench-island" });
      await request(app).post("/game").send({ game: "2-player", mapId: "map-2" });

      const units = (await request(app).get("/game/game-2/unit")).body;

      expect(units).toHaveLength(30);
      expect(units.filter(({ playerId }: any) => playerId === "player-1")).toHaveLength(15);
      expect(units[0]).toEqual({
        identifier: { id: "unit-1", gameId: "game-2" },
        definition: { scope: "unit", name: "infantry" },
        position: { x: 5, y: 7 },
        moved: false,
        acted: false,
        health: 100,
        playerId: "player-1",
        movementId: "movement-1",
        offenseIds: ["offense-1"],
      });
      expect(units.find(({ definition }: any) => definition.name === "tank")).toMatchObject({ offenseIds: ["offense-1", "offense-2"] });
      expect(units.find(({ definition }: any) => definition.name === "lander")).toMatchObject({ position: { x: 6, y: 6 }, offenseIds: [], transportId: "transport-1" });
    });

    it("places units that can move on their player's turn", async () => {
      const { app } = start();
      await request(app).post("/map").send({ map: "wrench-island" });
      await request(app).post("/game").send({ game: "2-player", mapId: "map-2" });

      const res = await request(app).get("/game/game-2/unit/unit-1/move");

      expect(res.status).toBe(200);
      expect(res.body.length).toBeGreaterThan(0);
    });

    it("refuses a map whose players are more than the game definition allows", async () => {
      const { app } = start();
      await request(app).post("/map").send({ map: "black-hole" });

      const refused = await request(app).post("/game").send({ game: "2-player", mapId: "map-2" });
      const accepted = await request(app).post("/game").send({ game: "4-player", mapId: "map-2" });

      expect(refused.status).toBe(409);
      expect(refused.body).toEqual({ error: "Game 2-player cannot be created on map map-2" });
      expect(accepted.status).toBe(200);
      expect((await request(app).get("/game")).body.map(({ identifier }: any) => identifier.id)).toEqual(["game-1", "game-2"]);
    });

    it("refuses a map that does not exist, and a game definition that does not", async () => {
      const { app } = start();
      const noMap = await request(app).post("/game").send({ game: "2-player", mapId: "map-2" });
      expect(noMap.status).toBe(409);
      expect(noMap.body).toEqual({ error: "Game 2-player cannot be created on map map-2" });
      const noGame = await request(app).post("/game").send({ game: "nope", mapId: "map-1" });
      expect(noGame.status).toBe(409);
      expect((await request(app).get("/game")).body).toEqual(objectsOf("game"));
    });

    it("asks for the name of the game and the id of its map", async () => {
      const { app } = start();
      const unnamed = await request(app).post("/game").send({ mapId: "map-1" });
      expect(unnamed.status).toBe(400);
      expect(unnamed.body).toEqual({ error: 'Expected the name of the game to create as "game"' });
      const unmapped = await request(app).post("/game").send({ game: "2-player" });
      expect(unmapped.status).toBe(400);
      expect(unmapped.body).toEqual({ error: 'Expected the id of the map of the game as "mapId"' });
    });
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["map", "terrain", "game", "player", "outpost", "unit", "movement", "offense", "transport"].map((scope) => join(directory, "object", `${scope}.json`));
    const before = files.map((file) => readFileSync(file, "utf8"));
    await request(app).post("/map").send({ map: "wrench-island" });
    await request(app).post("/game").send({ game: "2-player", mapId: "map-2" });
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
  });
});
