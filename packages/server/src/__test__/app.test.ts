import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { OFF_MAP_POSITION } from "@tac-tics/app-aw";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { addObjects, cleanUp, copyConfig, editObjects, getScopeFileFromConfig, realAppConfig } from "./config";

afterEach(cleanUp);

/** What an object file of the repo's config holds. */
const objectsOf = (scope: string): any[] => JSON.parse(readFileSync(getScopeFileFromConfig(dirname(realAppConfig), scope, "object"), "utf8"));

const attack = "attack";

/** A lookup of the id of the square of game-1 at a position: the static terrain of map-1 there, or else the outpost of game-1 there. */
const squareIdsOf = async (app: ReturnType<typeof createApp>) => {
  const squares = [...(await request(app).get("/map/map-1/terrain")).body, ...(await request(app).get("/game/game-1/outpost")).body];
  return ({ x, y }: { x: number; y: number }): string | undefined => squares.find(({ position }: any) => position.x === x && position.y === y)?.identifier.id;
};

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
      for (const path of ["player", "player/player-1", "outpost", "outpost/outpost-076", "outpost/outpost-076/deploy", "outpost/outpost-076/action/deploy", "unit", "unit/unit-1", "unit/unit-1/move", "unit/unit-1/capture", "unit/unit-1/supply", "unit/unit-1/action/attack", "unit/unit-1/action/transport", "unit/unit-1/action/supply", "unit/unit-1/action/move", "action/end-turn", "action/resign"]) {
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

    it("gives a unit by its id, with the key of its definition and the ids of its attacks", async () => {
      const res = await request(app).get("/game/game-1/unit/unit-1");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(tank);
      expect(res.body.definition).toEqual({ scope: "unit", name: "tank" });
      expect(res.body.attackIds).toEqual(["attack-1", "attack-2"]);
    });

    it("returns 404 for an unknown unit", async () => {
      const res = await request(app).get("/game/game-1/unit/nope");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Unit nope not found in game game-1" });
    });
  });

  // GET /game/game-1/outpost and GET /game/game-1/outpost/outpost-026
  describe("outposts", () => {
    it("lists the outposts of the game", async () => {
      const res = await request(app).get("/game/game-1/outpost");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(outposts);
    });

    it("gives an outpost of the game by its id, with the key of its definition, its position, its player and its deploy", async () => {
      const res = await request(app).get("/game/game-1/outpost/outpost-026");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(outposts.find((object) => object.identifier.id === "outpost-026"));
      expect(res.body.definition).toEqual({ scope: "outpost", name: "factory" });
      expect(res.body.position).toEqual({ x: 11, y: 1 });
      expect(res.body.playerId).toBe(blueMoon.identifier.id);
      expect(res.body.deployId).toBe("deploy-1");
    });

    it("lists the deploy of an outpost that deploys units, gives it by its id, and lists none for an outpost that deploys none", async () => {
      const deploy = { identifier: { id: "deploy-1", gameId: "game-1", outpostId: "outpost-026" }, definition: { scope: "deploy", name: "factory" } };
      expect((await request(app).get("/game/game-1/outpost/outpost-026/deploy")).body).toEqual([deploy]);
      expect((await request(app).get("/game/game-1/outpost/outpost-026/deploy/deploy-1")).body).toEqual(deploy);
      expect((await request(app).get("/game/game-1/outpost/outpost-039/deploy")).body).toEqual([]);
    });

    it("returns 404 for an unknown outpost, and for static terrain, which is no outpost", async () => {
      for (const id of ["nope", "terrain-033"]) {
        const res = await request(app).get(`/game/game-1/outpost/${id}`);
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: `Outpost ${id} not found in game game-1` });
      }
    });
  });

  // GET /map, GET /map/map-1, GET /map/map-1/terrain and GET /map/map-1/terrain/terrain-033
  describe("maps and their terrain", () => {
    it("lists the maps, and gives a map by its id", async () => {
      expect((await request(app).get("/map")).body).toEqual(objectsOf("map"));
      expect((await request(app).get("/map/map-1")).body).toEqual({ identifier: { id: "map-1" }, definition: { scope: "map", name: "spann-island" } });
    });

    it("lists the static terrain of the map: every square no outpost of a game on it covers", async () => {
      const res = await request(app).get("/map/map-1/terrain");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(terrain);
      expect(res.body).toHaveLength(150 - outposts.length);
      expect(res.body.filter((square: any) => square.definition.name === "sea")).toHaveLength(65);
    });

    it("gives the static terrain of the map by its id, with the key of its definition and its position", async () => {
      const res = await request(app).get("/map/map-1/terrain/terrain-033");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        identifier: { id: "terrain-033", mapId: "map-1" },
        definition: { scope: "terrain", name: "woods" },
        position: { x: 3, y: 2 },
      });
    });

    it("gives the sea of the map as static terrain, like any other", async () => {
      const res = await request(app).get("/map/map-1/terrain/terrain-149");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        identifier: { id: "terrain-149", mapId: "map-1" },
        definition: { scope: "terrain", name: "sea" },
        position: { x: 14, y: 9 },
      });
    });

    it("returns 404 for an unknown map, and for an unknown terrain or an outpost, which is not on the map", async () => {
      expect((await request(app).get("/map/nope/terrain")).body).toEqual({ error: "Map nope not found" });
      expect((await request(app).get("/map/map-1/terrain/nope")).body).toEqual({ error: "Terrain nope not found in map map-1" });
      expect((await request(app).get("/map/map-1/terrain/outpost-026")).status).toBe(404);
    });

    it("has no terrain under a game: the terrain of a game is the terrain of its map and the game's outposts", async () => {
      expect((await request(app).get("/game/game-1/terrain")).status).toBe(404);
    });
  });

  // GET /game/game-1/unit/unit-1/move, /attack and /transport
  describe("the objects of a unit", () => {
    it("lists the move and the attacks of the unit, and gives each by its id", async () => {
      expect((await request(app).get("/game/game-1/unit/unit-1/move")).body).toEqual(objectsOf("move"));
      expect((await request(app).get("/game/game-1/unit/unit-1/attack")).body).toEqual(objectsOf("attack"));
      expect((await request(app).get("/game/game-1/unit/unit-1/attack/attack-2")).body).toEqual(objectsOf("attack")[1]);
    });

    it("lists no transport for a unit that holds none", async () => {
      expect((await request(app).get("/game/game-1/unit/unit-1/transport")).body).toEqual([]);
    });

    it("returns 404 for an unknown object of the unit, and for the objects of an unknown unit", async () => {
      expect((await request(app).get("/game/game-1/unit/unit-1/move/move-2")).body).toEqual({ error: "Move move-2 not found in unit unit-1" });
      expect((await request(app).get("/game/game-1/unit/nope/move")).body).toEqual({ error: "Unit nope not found in game game-1" });
    });
  });

  // GET /definition/unit and GET /definition/unit/tank
  describe("definitions", () => {
    it("lists the definitions of a scope, and gives one by its name", async () => {
      const units = (await request(app).get("/definition/unit")).body;
      expect(units.map(({ definition }: any) => definition.name)).toContain("tank");
      expect((await request(app).get("/definition/unit/tank")).body).toEqual(units.find(({ definition }: any) => definition.name === "tank"));
    });

    it("gives the definition of an object at the key the object holds", async () => {
      const { scope, name } = tank.definition;
      expect((await request(app).get(`/definition/${scope}/${name}`)).body).toMatchObject({ definition: tank.definition, fuelMax: 60 });
    });
  });

  // GET /game/game-1/unit/unit-1/attack and GET /game/game-1/unit/unit-1/action/attack/unit-2
  describe("attacks", () => {
    it("lists none when the unit has no one to attack", async () => {
      const res = await request(app).get("/game/game-1/unit/unit-1/action/attack");
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("returns 404 for an unknown target", async () => {
      const res = await request(app).get("/game/game-1/unit/unit-1/action/attack/nope");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "nope not found" });
    });

    it("does not let a unit attack itself", async () => {
      expect((await request(app).get("/game/game-1/unit/unit-1/action/attack/unit-1")).status).toBe(404);
      expect((await request(app).post("/game/game-1/unit/unit-1/action/attack/unit-1")).status).toBe(409);
    });

    it("returns 404 for the attacks of an unknown unit", async () => {
      const res = await request(app).get("/game/game-1/unit/nope/action/attack");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Unit nope not found in game game-1" });
    });
  });

  it("only lets a GET at the objects: nothing but an action takes a POST", async () => {
    const objects = ["/game", "/game/game-1", "/game/game-1/player", "/game/game-1/outpost/outpost-076", "/game/game-1/unit", "/game/game-1/unit/unit-1", "/game/game-1/unit/unit-1/attack", "/map", "/map/map-1", "/map/map-1/terrain"];
    for (const path of objects) {
      for (const method of ["post", "put", "delete"] as const) {
        expect((await request(app)[method](path)).status, `${method} ${path}`).toBe(404);
      }
    }
    for (const method of ["put", "delete"] as const) {
      expect((await request(app)[method]("/game/game-1/unit/unit-1/action/attack")).status, method).toBe(404);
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
    moveId: "move-1",
    attackIds: [],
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

  /** The URI of the attacks of the tank: `/game/game-1/unit/unit-1/action/attack`. With a target, the URI of the attack on it: `/game/game-1/unit/unit-1/action/attack/enemy-recon`. */
  const attackPath = (targetId?: string) => `/game/game-1/unit/unit-1/action/attack${targetId ? `/${targetId}` : ""}`;
  const healthOf = async (app: ReturnType<typeof createApp>, id: string) => (await request(app).get(`/game/game-1/unit/${id}`)).body.health;
  const targetsOf = async (app: ReturnType<typeof createApp>) =>
    (await request(app).get(attackPath())).body.map((result: any) => result.action.target.identifier.id).sort();

  it("lists the result of each attack the unit can carry out from where it stands: on the enemies in range that it can damage", async () => {
    const { app } = start();
    const res = await request(app).get(attackPath());
    expect(res.status).toBe(200);
    expect(await targetsOf(app)).toEqual(["enemy-infantry", "enemy-lander", "enemy-recon"]);
    for (const result of res.body) {
      expect(Object.keys(result)).toEqual(["action"]);
      expect(result.action.name).toBe(attack);
      expect(result.action.unit).toMatchObject({ identifier: { id: "unit-1", gameId: "game-1" }, acted: true });
    }
  });

  it("previews the attack on a target it can carry out: its result as the action, with no move for an attack from where the unit stands, without the damage taken", async () => {
    const { app } = start();
    const res = await request(app).get(attackPath("enemy-recon"));
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(["action"]);
    expect(res.body.action).toMatchObject({ name: attack, target: { identifier: { id: "enemy-recon", gameId: "game-1" }, health: 15 } }); // the tank cannon does 85
    expect(await healthOf(app, "enemy-recon")).toBe(100);
  });

  it.each(["far-recon", "ally-recon"])("returns 404 for the attack on %s, which cannot be carried out", async (targetId) => {
    const { app } = start();
    const res = await request(app).get(attackPath(targetId));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Action attack cannot be carried out" });
  });

  it.each(["far-recon", "ally-recon"])("returns 409 when asked to carry out the attack on %s", async (targetId) => {
    const { app } = start();
    const res = await request(app).post(attackPath(targetId));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Action attack cannot be carried out" });
    expect(await healthOf(app, targetId)).toBe(100);
  });

  it("takes the damage of the first weapon that can hurt the target off its health", async () => {
    const { app } = start();
    const res = await request(app).post(attackPath("enemy-recon"));
    expect(res.status).toBe(200);
    expect(res.body.action).toMatchObject({ name: attack, target: { identifier: { id: "enemy-recon" }, health: 15 }, attack: { identifier: { id: "attack-1" } } }); // the tank cannon
    expect(await healthOf(app, "enemy-recon")).toBe(15);
  });

  it("falls back to the weapon that can hurt the target when the first cannot", async () => {
    const { app } = start();
    const res = await request(app).post(attackPath("enemy-infantry"));
    expect(res.status).toBe(200);
    expect(res.body.action).toMatchObject({ name: attack, target: { identifier: { id: "enemy-infantry" }, health: 25 }, attack: { identifier: { id: "attack-2" } } }); // the machine gun
    expect(await healthOf(app, "enemy-infantry")).toBe(25);
  });

  it("removes a unit the damage takes below zero health, taking the whole damage off its health", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...unit("wounded-recon", "recon", 4, 2), health: 30 }]);
    const app = createApp({ appConfigPath: appConfig });
    const res = await request(app).post(attackPath("wounded-recon"));
    expect(res.status).toBe(200);
    expect(res.body.action).toMatchObject({ name: attack, target: { identifier: { id: "wounded-recon" }, health: -55 }, attack: { identifier: { id: "attack-1" } } }); // the last unit of player-2, whose defeat and the end of the game that follows it the attack holds
    expect((await request(app).get("/game/game-1/unit/wounded-recon")).status).toBe(404);
    expect((await request(app).post(attackPath("wounded-recon"))).status).toBe(404);
    const units = (await request(app).get("/game/game-1/unit")).body.map((unit: any) => unit.identifier.id);
    expect(units).not.toContain("wounded-recon");
  });

  it("refuses to move the unit onto an ally, to wait or to attack", async () => {
    const { app } = start();
    expect((await request(app).post("/game/game-1/unit/unit-1/action/move/terrain-018")).status).toBe(409); // the ally recon is at (3, 1)
    expect((await request(app).post(`${attackPath("enemy-recon")}/terrain-018`)).status).toBe(409);
  });

  it("refuses to move the unit onto an enemy", async () => {
    const { app } = start();
    expect((await request(app).post("/game/game-1/unit/unit-1/action/move/terrain-032")).status).toBe(409); // the enemy lander is at (2, 2)
  });

  it("attacks from the end of the path the unit moves along first, in one request that saves the move, then the attack, and returns both", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [unit("enemy-recon", "recon", 5, 2)]); // two squares from the tank
    const app = createApp({ appConfigPath: appConfig });
    expect((await request(app).get(attackPath("enemy-recon"))).status).toBe(404);

    const res = await request(app).post(`${attackPath("enemy-recon")}/terrain-034`); // after a move onto (4, 2)

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ move: { name: "move", unit: { position: { x: 4, y: 2 }, moved: true, acted: false }, move: { fuel: 59 } }, action: { name: attack, unit: { position: { x: 4, y: 2 }, moved: true, acted: true } } });
    expect((await request(app).get("/game/game-1/unit/unit-1")).body).toMatchObject({ position: { x: 4, y: 2 }, moved: true, acted: true });
    expect((await request(app).get("/game/game-1/unit/unit-1/move")).body[0].fuel).toBe(59);
    expect(await healthOf(app, "enemy-recon")).toBeLessThan(100);
  });

  it("saves nothing of a move the unit can make when the attack at the end of it cannot be carried out", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [unit("enemy-recon", "recon", 5, 2)]);
    const app = createApp({ appConfigPath: appConfig });
    expect((await request(app).get("/game/game-1/unit/unit-1/action/move/terrain-048")).status).toBe(200);

    const res = await request(app).post(`${attackPath("enemy-recon")}/terrain-048`); // after a move onto (3, 3), out of range

    expect(res.status).toBe(409);
    expect((await request(app).get("/game/game-1/unit/unit-1")).body).toMatchObject({ position: { x: 3, y: 2 }, moved: false, acted: false });
    expect((await request(app).get("/game/game-1/unit/unit-1/move")).body[0].fuel).toBe(60);
  });

  it("refuses to attack on the turn of another player", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [unit("enemy-recon", "recon", 4, 2)]);
    editObjects(directory, "game", (games) => {
      games[0].playerTurn = 1;
    });
    const app = createApp({ appConfigPath: appConfig });
    expect((await request(app).post(attackPath("enemy-recon"))).status).toBe(409);
    expect(await healthOf(app, "enemy-recon")).toBe(100);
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
    expect(res.body.action).toMatchObject({ name: attack, target: { identifier: { id: "wounded-recon" }, health: 0 }, attack: { identifier: { id: "attack-1" } } }); // the last unit of player-2, whose defeat and the end of the game that follows it the attack holds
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

  it("takes the damage of the counterattack of a target that survives off the attacker, and spends a round of the target's weapon", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...unit("enemy-tank", "tank", 4, 2), attackIds: ["attack-3", "attack-4"] }]);
    addObjects(directory, "attack", [
      { identifier: { id: "attack-3", gameId: "game-1", unitId: "enemy-tank" }, definition: { scope: "attack", name: "tank1" }, ammo: 9 },
      { identifier: { id: "attack-4", gameId: "game-1", unitId: "enemy-tank" }, definition: { scope: "attack", name: "tank2" }, ammo: 99 },
    ]);
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post(attackPath("enemy-tank"));

    expect(res.status).toBe(200);
    expect(res.body.action).toMatchObject({ unit: { health: 81 }, target: { health: 45 }, counterAttack: { identifier: { id: "attack-3", unitId: "enemy-tank" }, ammo: 8 } }); // each cannon does 55; the counterattack is scaled by the 45 health left, less a fifth for the woods under the tank
    expect(await healthOf(app, "unit-1")).toBe(81);
    expect(await healthOf(app, "enemy-tank")).toBe(45);
    expect((await request(app).get("/game/game-1/unit/enemy-tank/attack/attack-3")).body.ammo).toBe(8);
  });

  it("refuses an attack only a weapon with no ammo left could make", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [unit("enemy-lander", "lander", 2, 2), unit("enemy-recon", "recon", 4, 2)]);
    editObjects(directory, "attack", (attacks) => {
      attacks.find((attack) => attack.identifier.id === "attack-1").ammo = 0; // the cannon
    });
    const app = createApp({ appConfigPath: appConfig });
    // The cannon is empty, and the machine gun cannot hurt a lander.
    expect(await targetsOf(app)).toEqual(["enemy-recon"]);
    expect((await request(app).post(attackPath("enemy-lander"))).status).toBe(409);
    expect(await healthOf(app, "enemy-lander")).toBe(100);
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["game", "attack", "player", "terrain", "unit"].map((scope) => getScopeFileFromConfig(directory, scope, "object"));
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
    moveId: "move-1",
    attackIds: [],
    transportId: undefined,
  };

  const start = () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [infantry]);
    addObjects(directory, "move", [{ identifier: { id: "move-1", gameId: "game-1", unitId: "infantry-1" }, definition: { scope: "move", name: "foot" }, fuel: 99 }]);
    return createApp({ appConfigPath: appConfig });
  };

  it("starts to capture the city, taking a tenth of the unit's health off the capture, marks the unit as acted, and refuses a second capture", async () => {
    const app = start();
    const capture = "capture";

    const first = await request(app).post("/game/game-1/unit/infantry-1/action/capture");

    const captureObject = { identifier: { id: "capture-1", gameId: "game-1", unitId: "infantry-1" }, definition: { scope: "capture", name: "infantry" }, health: 10 };
    expect(first.body.action).toMatchObject({ name: capture, unit: { identifier: { id: "infantry-1" }, acted: true, captureId: "capture-1" }, target: { identifier: { id: "outpost-039" } }, capture: captureObject });
    expect((await request(app).get("/game/game-1/unit/infantry-1/capture")).body).toEqual([captureObject]);
    expect((await request(app).get("/game/game-1/unit/infantry-1/capture/capture-1")).body).toEqual(captureObject);
    expect((await request(app).get("/game/game-1/outpost/outpost-039")).body).not.toHaveProperty("playerId");
    expect((await request(app).get("/game/game-1/unit/infantry-1")).body).toMatchObject({ acted: true, captureId: "capture-1" });
    expect((await request(app).post("/game/game-1/unit/infantry-1/action/capture")).status).toBe(409);
  });

  it("captures the city for the unit's player when the capture is over, on a later turn, and deletes the capture", async () => {
    const app = start();
    await request(app).post("/game/game-1/unit/infantry-1/action/capture");
    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");

    const second = await request(app).post("/game/game-1/unit/infantry-1/action/capture");

    expect(second.body.action).toMatchObject({ target: { identifier: { id: "outpost-039" }, playerId: "player-1" }, capture: { health: 0 } });
    expect((await request(app).get("/game/game-1/outpost/outpost-039")).body.playerId).toBe("player-1");
    expect((await request(app).get("/game/game-1/unit/infantry-1/capture")).body).toEqual([]);
    expect((await request(app).get("/game/game-1/unit/infantry-1")).body).not.toHaveProperty("captureId");
  });

  it("gives up the capture when the unit capturing the city moves off, on a later turn", async () => {
    const app = start();
    await request(app).post("/game/game-1/unit/infantry-1/action/capture");
    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");

    const wait = await request(app).post("/game/game-1/unit/infantry-1/action/move/terrain-024"); // the plain at (9, 1)

    expect(wait.status).toBe(200);
    expect(wait.body.move.capture).toMatchObject({ identifier: { id: "capture-1" }, health: 10 });
    expect((await request(app).get("/game/game-1/unit/infantry-1/capture")).body).toEqual([]);
    expect((await request(app).get("/game/game-1/unit/infantry-1")).body).not.toHaveProperty("captureId");
  });

  it("takes the capture with the unit capturing the city when it is destroyed, on the enemy's turn", async () => {
    const { directory, appConfig } = copyConfig();
    const enemy = { ...infantry, identifier: { id: "infantry-2", gameId: "game-1" }, playerId: "player-2", position: { x: 10, y: 2 }, attackIds: ["attack-3"] }; // next to the city
    addObjects(directory, "unit", [{ ...infantry, health: 30 }, enemy]);
    addObjects(directory, "attack", [{ identifier: { id: "attack-3", gameId: "game-1", unitId: "infantry-2" }, definition: { scope: "attack", name: "infantry" }, ammo: 99 }]);
    const app = createApp({ appConfigPath: appConfig });
    await request(app).post("/game/game-1/unit/infantry-1/action/capture");
    await request(app).post("/game/game-1/action/end-turn");
    expect((await request(app).get("/game/game-1/unit/infantry-1/capture")).body).toHaveLength(1);

    const res = await request(app).post("/game/game-1/unit/infantry-2/action/attack/infantry-1"); // the rifle does 55, less 9% for the 3 stars of the city under a target of 30 health

    expect(res.status).toBe(200);
    expect(res.body.action.target.health).toBe(-20);
    expect((await request(app).get("/game/game-1/unit/infantry-1")).status).toBe(404);
    expect((await request(app).get("/game/game-1/unit/infantry-1/capture")).status).toBe(404);
  });

  it("captures the city at the end of the path the unit moves along first, in one request", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...infantry, position: { x: 9, y: 1 } }]); // terrain-024, next to the city
    addObjects(directory, "move", [{ identifier: { id: "move-1", gameId: "game-1", unitId: "infantry-1" }, definition: { scope: "move", name: "foot" }, fuel: 99 }]);
    const app = createApp({ appConfigPath: appConfig });
    expect((await request(app).get("/game/game-1/unit/infantry-1/action/capture")).status).toBe(404);

    const res = await request(app).post("/game/game-1/unit/infantry-1/action/capture/outpost-039");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ move: { move: { fuel: 98 } }, action: { unit: { position: { x: 9, y: 2 }, moved: true, acted: true, captureId: "capture-1" }, target: { identifier: { id: "outpost-039" } }, capture: { health: 10 } } });
  });

  it("refuses to capture on the turn of another player", async () => {
    const app = start();
    await request(app).post("/game/game-1/action/end-turn");
    expect((await request(app).post("/game/game-1/unit/infantry-1/action/capture")).status).toBe(409);
  });

  it("refuses a unit that cannot capture, or is not on terrain that can be captured", async () => {
    const app = start();
    expect((await request(app).get("/game/game-1/unit/unit-1/action/capture")).status).toBe(404);
    expect((await request(app).post("/game/game-1/unit/unit-1/action/capture")).status).toBe(409);
  });

  it("hands the turn to the next player, then to the first of the next turn, and starts the turn of each right after", async () => {
    const app = start();
    const endTurn = "end-turn";
    const startTurn = (playerId: string) => ({
      name: "start-turn",
      spendFuel: { name: "spend-fuel", moves: [], destroyed: [] },
      addFunds: { name: "add-funds", player: { identifier: { id: playerId }, funds: 5000 } },
      repairAll: { name: "repair-all", player: { identifier: { id: playerId } } },
      supplyAll: { name: "supply-all", moves: [], attacks: [] },
    });

    expect((await request(app).get("/game/game-1/action/end-turn")).body).toMatchObject({ name: endTurn, game: { turn: 0, playerTurn: 1 } });
    expect((await request(app).get("/game/game-1")).body).toMatchObject({ turn: 0, playerTurn: 0 });
    expect((await request(app).post("/game/game-1/action/end-turn")).body).toMatchObject([
      { name: endTurn, game: { turn: 0, playerTurn: 1 } },
      startTurn("player-2"),
      { name: "save-game" },
    ]);
    expect((await request(app).post("/game/game-1/action/end-turn")).body).toMatchObject([
      { name: endTurn, game: { turn: 1, playerTurn: 0 } },
      startTurn("player-1"),
      { name: "save-game" },
    ]);
    expect((await request(app).get("/game/game-1")).body).toMatchObject({ turn: 1, playerTurn: 0 });
  });

  it("resigns the player who has the turn: they leave the game with their units, their outposts are left to no player, and the next player starts their turn", async () => {
    const app = start();

    expect((await request(app).get("/game/game-1/action/resign")).body).toMatchObject({ name: "resign", game: { turn: 0, playerTurn: 0 }, player: { identifier: { id: "player-1" } } });
    expect((await request(app).get("/game/game-1/player/player-1")).status).toBe(200);
    expect((await request(app).post("/game/game-1/action/resign")).body).toMatchObject([
      { name: "resign", game: { turn: 0, playerTurn: 0 }, player: { identifier: { id: "player-1" } }, units: [{ identifier: { id: "unit-1" } }, { identifier: { id: "infantry-1" } }] },
      { name: "end-turn", game: { turn: 0, playerTurn: 1 } },
      { name: "start-turn", spendFuel: { name: "spend-fuel" }, addFunds: { name: "add-funds", player: { identifier: { id: "player-2" }, funds: 5000 } }, repairAll: { name: "repair-all" }, supplyAll: { name: "supply-all" } },
      { name: "save-game" },
    ]);
    expect((await request(app).get("/game/game-1/player/player-1")).status).toBe(404);
    expect((await request(app).get("/game/game-1/unit/unit-1")).status).toBe(404);
    expect((await request(app).get("/game/game-1/unit/infantry-1")).status).toBe(404);
    expect((await request(app).get("/game/game-1/outpost")).body.filter(({ playerId }: { playerId?: string }) => playerId === "player-1")).toEqual([]);
    expect((await request(app).get("/game/game-1")).body).toMatchObject({ turn: 0, playerTurn: 1 });
  });

  it("refuses the resignation of the last player of a game", async () => {
    const app = start();
    await request(app).post("/game/game-1/action/resign");

    expect((await request(app).get("/game/game-1/action/resign")).status).toBe(404);
    expect((await request(app).post("/game/game-1/action/resign")).status).toBe(409);
  });

  it("has no route to start a turn, spend fuel, add funds, repair all units or supply all units: only the end of the turn before them carries them out", async () => {
    const app = start();
    for (const path of ["/game/game-1/action/start-turn", "/game/game-1/action/spend-fuel", "/game/game-1/action/add-funds", "/game/game-1/action/repair-all", "/game/game-1/action/supply-all"]) {
      expect((await request(app).get(path)).status, path).toBe(404);
      expect((await request(app).post(path)).status, path).toBe(404);
    }
  });

  it("adds 1000 to the funds of the player who has the turn next for each outpost they hold, before the repair of their units", async () => {
    const app = start();

    const [, { addFunds: funded }] = (await request(app).post("/game/game-1/action/end-turn")).body;

    expect(funded).toEqual({ name: "add-funds", player: { identifier: { id: "player-2", gameId: "game-1" }, definition: { scope: "player", name: "blue-moon" }, order: 1, funds: 5000, defeated: false } }); // player-2 holds 5 outposts
    expect((await request(app).get("/game/game-1/player/player-2")).body.funds).toBe(5000);
  });

  it("makes the units of the player who has the turn next ready again", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...infantry, playerId: "player-2", moved: true, acted: true }]);
    const app = createApp({ appConfigPath: appConfig });

    await request(app).post("/game/game-1/action/end-turn");

    expect((await request(app).get("/game/game-1/unit/infantry-1")).body).toMatchObject({ moved: false, acted: false });
  });

  /** A wounded infantry of player-2 at `position`, with its move low on fuel and its rifle low on ammo. */
  const addWoundedOf = (directory: string, id: string, position: { x: number; y: number }) => {
    addObjects(directory, "unit", [{ ...infantry, identifier: { id, gameId: "game-1" }, playerId: "player-2", position, health: 50, attackIds: ["attack-9"] }]);
    addObjects(directory, "move", [{ identifier: { id: "move-1", gameId: "game-1", unitId: id }, definition: { scope: "move", name: "foot" }, fuel: 10 }]);
    addObjects(directory, "attack", [{ identifier: { id: "attack-9", gameId: "game-1", unitId: id }, definition: { scope: "attack", name: "infantry" }, ammo: 5 }]);
  };

  /** The health of the unit `id`, the fuel of its move and the ammo of its rifle. */
  const suppliesOf = async (app: ReturnType<typeof createApp>, id: string) => [
    (await request(app).get(`/game/game-1/unit/${id}`)).body.health,
    (await request(app).get(`/game/game-1/unit/${id}/move/move-1`)).body.fuel,
    (await request(app).get(`/game/game-1/unit/${id}/attack/attack-9`)).body.ammo,
  ];

  it("repairs the units of the next player that stand on the outposts it holds by 20 health for a fifth of their cost, and fills up their fuel and ammo", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [infantry]);
    addWoundedOf(directory, "infantry-2", { x: 11, y: 1 }); // outpost-026, a factory of player-2
    editObjects(directory, "player", (players) => {
      players.find((player) => player.identifier.id === "player-2").funds = 1000;
    });
    const app = createApp({ appConfigPath: appConfig });

    const [ended, { repairAll: started }] = (await request(app).post("/game/game-1/action/end-turn")).body;

    expect(ended.units).toContainEqual(expect.objectContaining({ identifier: { id: "infantry-2", gameId: "game-1" }, health: 50 }));
    expect(started.player).toMatchObject({ identifier: { id: "player-2" }, funds: 5800 }); // 1000, and 5000 for its 5 outposts, less 200: an infantry costs 1000
    expect((await request(app).get("/game/game-1/player/player-2")).body.funds).toBe(5800);
    expect(started.units).toContainEqual(expect.objectContaining({ identifier: { id: "infantry-2", gameId: "game-1" }, health: 70, moved: false, acted: false }));
    expect(started).toMatchObject({ moves: [{ identifier: { unitId: "infantry-2" }, fuel: 99 }], attacks: [{ identifier: { unitId: "infantry-2" }, ammo: 99 }] });
    expect(await suppliesOf(app, "infantry-2")).toEqual([70, 99, 99]);
    expect((await request(app).get("/game/game-1/unit/infantry-1")).body.health).toBe(100);
  });

  it("repairs and refills the ground units of the next player on its cities and headquarters, as on its factories, though they deploy nothing", async () => {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "outpost", (outposts) => {
      outposts.find(({ identifier }) => identifier.id === "outpost-039").playerId = "player-2";
    });
    addWoundedOf(directory, "infantry-2", { x: 9, y: 2 }); // outpost-039, a city given to player-2
    addWoundedOf(directory, "infantry-3", { x: 12, y: 2 }); // outpost-042, the headquarters of player-2
    const app = createApp({ appConfigPath: appConfig });

    await request(app).post("/game/game-1/action/end-turn");

    expect(await suppliesOf(app, "infantry-2")).toEqual([70, 99, 99]);
    expect(await suppliesOf(app, "infantry-3")).toEqual([70, 99, 99]);
  });

  it("spends the daily fuel of the air and sea units of the next player first, and destroys one that runs out, with its move", async () => {
    const { directory, appConfig } = copyConfig();
    const flyer = (id: string, name: string) => ({ ...infantry, identifier: { id, gameId: "game-1" }, definition: { scope: "unit", name }, playerId: "player-2", attackIds: [] });
    addObjects(directory, "unit", [{ ...flyer("fighter-1", "fighter"), position: { x: 0, y: 0 } }, { ...flyer("copter-1", "b-copter"), position: { x: 1, y: 0 } }]);
    addObjects(directory, "move", [
      { identifier: { id: "move-1", gameId: "game-1", unitId: "fighter-1" }, definition: { scope: "move", name: "air" }, fuel: 4 },
      { identifier: { id: "move-1", gameId: "game-1", unitId: "copter-1" }, definition: { scope: "move", name: "air" }, fuel: 20 },
    ]);
    const app = createApp({ appConfigPath: appConfig });

    const [, { spendFuel: spent }] = (await request(app).post("/game/game-1/action/end-turn")).body;

    expect(spent).toMatchObject({ name: "spend-fuel", moves: [{ identifier: { unitId: "fighter-1" }, fuel: 0 }, { identifier: { unitId: "copter-1" }, fuel: 18 }], destroyed: [{ identifier: { id: "fighter-1" } }] });
    expect((await request(app).get("/game/game-1/unit/fighter-1")).status).toBe(404);
    expect((await request(app).get("/game/game-1/unit/copter-1/move/move-1")).body.fuel).toBe(18);
  });

  it("previews only the end of the turn, which neither repairs nor supplies anything", async () => {
    const { directory, appConfig } = copyConfig();
    addWoundedOf(directory, "infantry-2", { x: 11, y: 1 });
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).get("/game/game-1/action/end-turn");

    expect(Object.keys(res.body)).toEqual(["name", "game", "units"]);
    expect(res.body.units).toContainEqual(expect.objectContaining({ identifier: { id: "infantry-2", gameId: "game-1" }, health: 50 }));
    expect(await suppliesOf(app, "infantry-2")).toEqual([50, 10, 5]);
  });

  it("still fills up the fuel and ammo of a unit on an outpost of the next player who cannot pay for its repair", async () => {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "outpost", (outposts) => {
      outposts.filter(({ identifier, playerId }) => playerId === "player-2" && identifier.id !== "outpost-026").forEach((outpost) => delete outpost.playerId);
    });
    addObjects(directory, "unit", [{ ...infantry, identifier: { id: "tank-2", gameId: "game-1" }, definition: { scope: "unit", name: "mid-tank" }, playerId: "player-2", position: { x: 11, y: 1 }, health: 50, attackIds: ["attack-9"] }]); // outpost-026, a factory of player-2
    addObjects(directory, "move", [{ identifier: { id: "move-1", gameId: "game-1", unitId: "tank-2" }, definition: { scope: "move", name: "tread" }, fuel: 10 }]);
    addObjects(directory, "attack", [{ identifier: { id: "attack-9", gameId: "game-1", unitId: "tank-2" }, definition: { scope: "attack", name: "mid-tank2" }, ammo: 5 }]);
    const app = createApp({ appConfigPath: appConfig });

    await request(app).post("/game/game-1/action/end-turn");

    expect(await suppliesOf(app, "tank-2")).toEqual([50, 50, 99]);
    expect((await request(app).get("/game/game-1/player/player-2")).body.funds).toBe(1000); // 10 health of a mid-tank costs 1600, more than its one outpost gives
  });

  it("fills up the fuel and ammo of the units of the next player next to its APC, without repairing them", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...infantry, identifier: { id: "apc-1", gameId: "game-1" }, definition: { scope: "unit", name: "apc" }, playerId: "player-2", position: { x: 5, y: 5 }, supplyId: "supply-1" }]);
    addObjects(directory, "supply", [{ identifier: { id: "supply-1", gameId: "game-1", unitId: "apc-1" }, definition: { scope: "supply", name: "apc" } }]);
    addWoundedOf(directory, "infantry-3", { x: 5, y: 6 });
    addWoundedOf(directory, "infantry-4", { x: 6, y: 6 }); // only diagonal to the APC
    const app = createApp({ appConfigPath: appConfig });

    const [, { supplyAll: supplied }] = (await request(app).post("/game/game-1/action/end-turn")).body;

    expect(supplied.name).toBe("supply-all");
    expect(supplied.moves.map(({ identifier }: any) => identifier.unitId)).toEqual(["infantry-3"]);
    expect(await suppliesOf(app, "infantry-3")).toEqual([50, 99, 99]);
    expect(await suppliesOf(app, "infantry-4")).toEqual([50, 10, 5]);
    expect((await request(app).get("/game/game-1/unit/apc-1")).body).toMatchObject({ moved: false, acted: false });
  });

  it("returns 404 for the end of the turn of an unknown game", async () => {
    expect((await request(start()).post("/game/nope/action/end-turn")).status).toBe(404);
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

describe("createApp waiting", () => {
  /** The URI of the wait of the tank where it stands: `/game/game-1/unit/unit-1/action/move`. With terrain, the URI of the wait at the end of a move onto each in turn: `/game/game-1/unit/unit-1/action/move/terrain-034/terrain-049`. */
  const waitPath = (...terrainIds: string[]) => `/game/game-1/unit/unit-1/action/move${terrainIds.map((id) => `/${id}`).join("")}`;

  /** An app on a copy of the repo's config, where the tank is at (3, 2) with 60 fuel; `change` can edit the copy's objects and definitions first. */
  function start(change: (directory: string) => void = () => undefined) {
    const { directory, appConfig } = copyConfig();
    change(directory);
    return { app: createApp({ appConfigPath: appConfig }), directory };
  }

  const tankOf = async (app: ReturnType<typeof createApp>) => (await request(app).get("/game/game-1/unit/unit-1")).body;

  it("waits where the unit stands: the unit is marked as acted, and nothing moves", async () => {
    const { app } = start();
    const res = await request(app).post(waitPath());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ action: { name: "wait", unit: await tankOf(app) } });
    expect(await tankOf(app)).toMatchObject({ position: { x: 3, y: 2 }, moved: false, acted: true });
  });

  it("waits at the end of a path onto any terrain next to the unit that it can move onto", async () => {
    const { app } = start();
    for (const id of ["terrain-018", "terrain-032", "terrain-034", "terrain-048"]) {
      expect((await request(app).get(waitPath(id))).status, id).toBe(200);
    }
  });

  it("refuses a path onto terrain the unit's move cannot enter", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "terrain", (terrain) => {
        terrain.find(({ identifier }) => identifier.id === "terrain-034").definition.name = "mountain"; // a tread has no cost for a mountain
      }),
    );
    expect((await request(app).get(waitPath("terrain-034"))).status).toBe(404);
    expect((await request(app).post(waitPath("terrain-034"))).status).toBe(409);
  });

  it("previews a wait at the end of a path without moving the unit", async () => {
    const { app } = start();
    const res = await request(app).get(waitPath("terrain-034"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ move: { name: "move", move: { fuel: 59 } }, action: { name: "wait", unit: { identifier: { id: "unit-1" }, position: { x: 4, y: 2 }, moved: true, acted: true } } }); // a plain costs 1
    expect((await tankOf(app)).position).toEqual({ x: 3, y: 2 });
    expect((await request(app).post(waitPath("terrain-034"))).body.move.move.fuel).toBe(59); // the preview spent none of the 60
  });

  it("moves the unit along its path, then waits: the unit is on the terrain, as moved and acted, and the cost of it is off its fuel", async () => {
    const { app } = start();
    const res = await request(app).post(waitPath("terrain-034"));
    expect(res.status).toBe(200);
    const tank = await tankOf(app);
    const [move] = objectsOf("move");
    expect(res.body).toEqual({ move: { name: "move", unit: { ...tank, acted: false }, move: { ...move, fuel: 59 }, interrupted: false }, action: { name: "wait", unit: tank } });
    expect(tank).toMatchObject({ position: { x: 4, y: 2 }, moved: true, acted: true, health: 100 });
  });

  it("refuses to wait, or to move, once the unit has acted", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "unit", (units) => {
        units[0].acted = true;
      }),
    );
    expect((await request(app).get(waitPath())).status).toBe(404);
    expect((await request(app).post(waitPath("terrain-034"))).status).toBe(409);
    expect((await tankOf(app)).position).toEqual({ x: 3, y: 2 });
  });

  it("refuses to move or act again once the unit has moved and waited, until its player's next turn", async () => {
    const { app } = start();
    await request(app).post(waitPath("terrain-034"));
    expect((await request(app).post(waitPath("terrain-049"))).status).toBe(409);
    expect((await request(app).post(waitPath())).status).toBe(409);
    expect((await tankOf(app)).position).toEqual({ x: 4, y: 2 });
    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");
    expect((await request(app).post(waitPath("terrain-049"))).status).toBe(200);
  });

  it("refuses to wait on the turn of another player", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "game", (games) => {
        games[0].playerTurn = 1;
      }),
    );
    expect((await request(app).get(waitPath())).status).toBe(404);
    expect((await request(app).post(waitPath("terrain-034"))).status).toBe(409);
  });

  it("refuses a path onto the sea of the map, which the unit's move cannot enter", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "unit", (units) => {
        units[0].position = { x: 1, y: 2 }; // the sea is at (1, 1) and (0, 2)
      }),
    );
    expect((await request(app).get(waitPath("terrain-032"))).status).toBe(200);
    expect((await request(app).get(waitPath("outpost-046"))).status).toBe(200);
    expect((await request(app).get(waitPath("terrain-030"))).status).toBe(404);
    expect((await request(app).post(waitPath("terrain-030"))).status).toBe(409);
  });

  it("refuses a terrain that is not next to the unit", async () => {
    const { app } = start();
    const post = await request(app).post(waitPath("terrain-017"));
    expect(post.status).toBe(409);
    expect(post.body).toEqual({ error: "Action move cannot be carried out" });
    expect((await request(app).get(waitPath("terrain-017"))).status).toBe(404);
    expect((await tankOf(app)).position).toEqual({ x: 3, y: 2 });
  });

  it("refuses to move a unit with no fuel left, which can still wait where it stands", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "move", (moves) => {
        moves[0].fuel = 0;
      }),
    );
    expect((await request(app).post(waitPath("terrain-034"))).status).toBe(409);
    expect((await request(app).post(waitPath())).status).toBe(200);
  });

  it("moves through each terrain given, in order, in one move", async () => {
    const { app } = start();
    const res = await request(app).post(waitPath("terrain-034", "terrain-049"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ move: { move: { fuel: 58 } }, action: { unit: { position: { x: 4, y: 3 } } } }); // a plain each
    expect((await tankOf(app)).position).toEqual({ x: 4, y: 3 });
  });

  it("asks for terrain that is in the game, every one of it", async () => {
    const { app } = start();
    expect((await request(app).post(waitPath("terrain-034", "nope"))).body).toEqual({ error: "nope not found" });
    expect((await tankOf(app)).position).toEqual({ x: 3, y: 2 });
  });

  it("returns 404 for a terrain that is not in the game, and for a unit that is not", async () => {
    const { app } = start();
    const terrain = await request(app).post(waitPath("nope"));
    expect(terrain.status).toBe(404);
    expect(terrain.body).toEqual({ error: "nope not found" });
    expect((await request(app).get("/game/game-1/unit/nope/action/move")).status).toBe(404);
  });

  it("has no wait, join or load route: moving carries out each, as the square the path ends on implies", async () => {
    const { app } = start();
    for (const name of ["wait", "join", "load"]) {
      expect((await request(app).get(`/game/game-1/unit/unit-1/action/${name}/terrain-034`)).status, name).toBe(404);
      expect((await request(app).post(`/game/game-1/unit/unit-1/action/${name}/terrain-034`)).status, name).toBe(404);
    }
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const file = join(directory, "object", "unit.json");
    const before = readFileSync(file, "utf8");
    await request(app).post(waitPath("terrain-034"));
    expect(readFileSync(file, "utf8")).toBe(before);
  });
});

describe("createApp deploying", () => {
  /** The URI of the deploy of a unit onto an outpost: `/game/game-1/outpost/outpost-076/action/deploy/infantry`. */
  const deployPath = (outpostId: string, unit?: string) => `/game/game-1/outpost/${outpostId}/action/deploy${unit ? `/${unit}` : ""}`;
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

  it("deploys a new unit on the outpost, for the player whose turn it is, and saves it", async () => {
    const { app } = start();
    const res = await request(app).post(deployPath("outpost-076", "infantry"));
    expect(res.status).toBe(200);
    expect((await request(app).get("/game/game-1/unit/unit-2")).body).toEqual(res.body.unit);
    expect(res.body.unit).toEqual({
      identifier: { id: "unit-2", gameId: "game-1" },
      definition: { scope: "unit", name: "infantry" },
      position: { x: 1, y: 5 },
      moved: true,
      acted: true,
      health: 100,
      playerId: "player-1",
      moveId: "move-1",
      attackIds: ["attack-1"],
      transportId: undefined,
    });
  });

  it("deploys a unit that can neither move nor act until its player's next turn", async () => {
    const { app } = start();
    await request(app).post(deployPath("outpost-076", "infantry"));
    expect((await request(app).post("/game/game-1/unit/unit-2/action/move")).status).toBe(409);
    expect((await request(app).post("/game/game-1/unit/unit-2/action/move/terrain-061")).status).toBe(409);
    await request(app).post("/game/game-1/action/end-turn");
    expect((await request(app).post("/game/game-1/unit/unit-2/action/move")).status).toBe(409); // the turn of player-2
    await request(app).post("/game/game-1/action/end-turn");
    expect((await request(app).post("/game/game-1/unit/unit-2/action/move/terrain-061")).status).toBe(200);
  });

  it("deploys a transporter with a transport of its own, which can load a unit", async () => {
    const { app } = start();
    const transporter = await request(app).post(deployPath("outpost-076", "apc"));
    const rider = await request(app).post(deployPath("outpost-091", "infantry"));
    expect(transporter.body.unit).toMatchObject({ identifier: { id: "unit-2" }, transportId: "transport-1" });
    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");

    const res = await request(app).get(`/game/game-1/unit/${rider.body.unit.identifier.id}/action/move/outpost-076`);

    expect(res.status).toBe(200);
    expect(res.body.action.transport).toEqual({ identifier: { id: "transport-1", gameId: "game-1", unitId: "unit-2" }, definition: { scope: "transport", name: "apc" }, unitIds: ["unit-3"] });
  });

  it("saves the new unit and the funds", async () => {
    const { app } = start();
    await request(app).post(deployPath("outpost-076", "infantry"));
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
    const res = await request(app).post(deployPath("outpost-026", "infantry"));
    expect(res.status).toBe(200);
    expect(res.body.unit.playerId).toBe("player-2");
    expect(await fundsOf(app, "player-2")).toBe(4000);
    expect(await fundsOf(app)).toBe(10000);
  });

  it("refuses to deploy when no player has the turn", async () => {
    const { app } = start(10000, (directory) =>
      editObjects(directory, "game", (games) => {
        games[0].playerTurn = 5;
      }),
    );
    const post = await request(app).post(deployPath("outpost-076", "infantry"));
    expect(post.status).toBe(409);
    expect(post.body).toEqual({ error: "Action deploy cannot be carried out" });
    expect((await request(app).get(deployPath("outpost-076", "infantry"))).status).toBe(404);
    expect(await everyone(app)).toEqual(["unit-1"]);
  });

  it("previews a deploy without making it", async () => {
    const { app } = start();
    const res = await request(app).get(deployPath("outpost-076", "infantry"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: "deploy", unit: { identifier: { id: "unit-2" }, definition: { scope: "unit", name: "infantry" } }, player: { identifier: { id: "player-1" }, funds: 9000 } });
    expect(await everyone(app)).toEqual(["unit-1"]);
    expect(await fundsOf(app)).toBe(10000);
  });

  it("deploys a unit that can move, and attack with the attacks it was given", async () => {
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
          moveId: "move-1",
          attackIds: [],
          transportId: undefined,
        },
      ]),
    );
    await request(app).post(deployPath("outpost-076", "infantry"));
    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");

    expect((await request(app).post("/game/game-1/unit/unit-2/action/attack/enemy-infantry/terrain-078")).status).toBe(409); // two squares away
    const attack = await request(app).post("/game/game-1/unit/unit-2/action/attack/enemy-infantry/terrain-061"); // (1, 4) is next to (1, 5)
    expect(attack.status).toBe(200); // (2, 4) is next to (1, 4)
    expect((await request(app).get("/game/game-1/unit/enemy-infantry")).body.health).toBe(51); // the rifle: 55, less a tenth for the plain under it
  });

  it("deploys one unit after another with the next id, until the funds run out", async () => {
    const { app } = start(1500);
    const first = await request(app).post(deployPath("outpost-076", "infantry"));
    expect(first.body.unit.identifier.id).toBe("unit-2");
    expect(await fundsOf(app)).toBe(500);
    const second = await request(app).post(deployPath("outpost-091", "infantry"));
    expect(second.status).toBe(409);
    expect(await everyone(app)).toEqual(["unit-1", "unit-2"]);
  });

  it("refuses a second unit on the same outpost", async () => {
    const { app } = start();
    expect((await request(app).post(deployPath("outpost-076", "infantry"))).status).toBe(200);
    const again = await request(app).post(deployPath("outpost-076", "infantry"));
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: "Action deploy cannot be carried out" });
    expect(await fundsOf(app)).toBe(9000);
  });

  it.each([
    ["an outpost nobody controls", "outpost-039", "infantry", 10000],
    ["an outpost another player controls", "outpost-026", "infantry", 10000],
    ["a unit the player cannot afford", "outpost-076", "infantry", 999],
    ["a unit that is not defined", "outpost-076", "ghost", 10000],
    ["a unit the deploy definition of the factory does not allow", "outpost-076", "fighter", 100000],
    ["the headquarters of the player, which deploys no units", "outpost-092", "infantry", 10000],
  ])("refuses to deploy on %s", async (_reason, outpostId, unit, funds) => {
    const { app } = start(funds);
    const res = await request(app).post(deployPath(outpostId, unit));
    expect(res.status).toBe(409);
    expect(await everyone(app)).toEqual(["unit-1"]);
    expect(await fundsOf(app)).toBe(funds);
  });

  it.each([
    ["the static terrain of the map", "terrain-032"],
    ["the sea of the map", "terrain-001"],
  ])("returns 404 for %s, which is no outpost", async (_reason, terrainId) => {
    const { app } = start();
    const res = await request(app).post(deployPath(terrainId, "infantry"));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: `Outpost ${terrainId} not found in game game-1` });
    expect(await everyone(app)).toEqual(["unit-1"]);
  });

  it("asks for the name of the unit, which it cannot list, and for an outpost that is in the game", async () => {
    const { app } = start();
    for (const method of ["get", "post"] as const) {
      const unnamed = await request(app)[method](deployPath("outpost-076"));
      expect(unnamed.status, method).toBe(400);
      expect(unnamed.body, method).toEqual({ error: "Action deploy is missing an argument" });
    }
    const unknown = await request(app).post(deployPath("nope", "infantry"));
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: "Outpost nope not found in game game-1" });
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["unit", "attack", "player"].map((scope) => getScopeFileFromConfig(directory, scope, "object"));
    const before = files.map((file) => readFileSync(file, "utf8"));
    await request(app).post(deployPath("outpost-076", "tank"));
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
  });
});

describe("createApp loading and unloading", () => {
  const load = "load";
  const transport = "transport";

  /** A unit of player-1 of the kind `definition` at (`x`, `y`), as the object file holds it. */
  const unit = (id: string, definition: string, x: number, y: number) => ({
    identifier: { id, gameId: "game-1" },
    definition: { scope: "unit", name: definition },
    position: { x, y },
    moved: false,
    acted: false,
    health: 100,
    playerId: "player-1",
    moveId: "move-1",
    attackIds: [],
    transportId: undefined,
  });

  /** The move of the unit `unitId`, as the object file holds it. */
  const moveOf = (unitId: string, name: string, fuel: number) => ({
    identifier: { id: "move-1", gameId: "game-1", unitId },
    definition: { scope: "move", name },
    fuel,
  });

  /** The apc, holding its transport, as the object file holds it. */
  const apc = () => ({ ...unit("apc-1", "apc", 2, 4), transportId: "transport-1" });

  /** The transport of the apc, holding the units `unitIds`. */
  const transportOf = (unitIds: string[]) => ({ identifier: { id: "transport-1", gameId: "game-1", unitId: "apc-1" }, definition: { scope: "transport", name: "apc" }, unitIds });

  /**
   * An app on a copy of the repo's config where, on Spann Island, an apc with an empty transport is on the plain terrain-062 at (2, 4), with an
   * infantry next to it on the plain terrain-061 at (1, 4), another on the city outpost-047 at (2, 3), and a recon on the road terrain-077 at (2, 5).
   */
  function start() {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [apc(), unit("infantry-1", "infantry", 1, 4), unit("infantry-2", "infantry", 2, 3), unit("recon-1", "recon", 2, 5)]);
    addObjects(directory, "transport", [transportOf([])]);
    addObjects(directory, "move", [moveOf("apc-1", "tread", 70), moveOf("infantry-1", "foot", 99), moveOf("infantry-2", "foot", 99), moveOf("recon-1", "tire", 80)]);
    return { app: createApp({ appConfigPath: appConfig }), directory };
  }

  const unitOf = async (app: ReturnType<typeof createApp>, id: string) => (await request(app).get(`/game/game-1/unit/${id}`)).body;
  /** The status of the preview of the wait of the unit `id` at the end of a move onto each of `terrainIds` in turn, or where it stands. */
  const waitOf = async (app: ReturnType<typeof createApp>, id: string, ...terrainIds: string[]) => (await request(app).get(`/game/game-1/unit/${id}/action/move${terrainIds.map((terrainId) => `/${terrainId}`).join("")}`)).status;
  const transportsOf = async (app: ReturnType<typeof createApp>, id: string) => {
    const idAt = await squareIdsOf(app);
    return (await request(app).get(`/game/game-1/unit/${id}/action/transport`)).body.map(({ action }: any) => `${action.target.identifier.id} onto ${idAt(action.target.position)}`).sort();
  };
  /** The URI of the load of the unit `id` into the unit at the end of a move onto each of `terrainIds` in turn, or where it stands. */
  const loadPath = (id: string, ...terrainIds: string[]) => `/game/game-1/unit/${id}/action/move${terrainIds.map((terrainId) => `/${terrainId}`).join("")}`;
  /** The status of the preview of the load of the unit `id` into the unit at the end of a move onto each of `terrainIds` in turn, or where it stands. */
  const loadOf = async (app: ReturnType<typeof createApp>, id: string, ...terrainIds: string[]) => (await request(app).get(loadPath(id, ...terrainIds))).status;
  const loadInto = (app: ReturnType<typeof createApp>) => request(app).post(loadPath("infantry-1", "terrain-062"));

  it("previews a load at the end of a move onto the transporter without making it: the move leaves the unit on the transporter's square, and the load takes it off the map, as acted, into the transporter's transport", async () => {
    const { app } = start();

    const res = await request(app).get(loadPath("infantry-1", "terrain-062"));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      move: { interrupted: false, unit: { position: { x: 2, y: 4 }, moved: true, acted: false } },
      action: { name: load, unit: { position: OFF_MAP_POSITION, moved: true, acted: true }, target: apc(), transport: transportOf(["infantry-1"]) },
    });
    expect(await unitOf(app, "infantry-1")).toEqual(unit("infantry-1", "infantry", 1, 4));
    expect(await waitOf(app, "infantry-1")).toBe(200);
  });

  it("loads the unit after moving it onto the transporter, in one request: it spends the fuel, is off the map as moved and acted, and is held by the transporter's transport", async () => {
    const { app } = start();

    const res = await loadInto(app);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ move: { move: { fuel: 98 }, interrupted: false }, action: { name: load, unit: { position: OFF_MAP_POSITION, moved: true, acted: true }, transport: transportOf(["infantry-1"]) } });
    expect(await unitOf(app, "infantry-1")).toMatchObject({ position: OFF_MAP_POSITION, moved: true, acted: true });
    expect(await unitOf(app, "apc-1")).toEqual(apc());
    expect(await transportsOf(app, "apc-1")).toContain("infantry-1 onto terrain-061");
  });

  it("moves onto the transporter only to load: any other action at the end of a move onto it is refused, and saves nothing", async () => {
    const { app } = start();
    expect((await request(app).get(loadPath("infantry-1", "terrain-062"))).body.action.name).toBe(load);
    expect((await request(app).post("/game/game-1/unit/infantry-1/action/supply/terrain-062")).status).toBe(409);
    expect(await unitOf(app, "infantry-1")).toEqual(unit("infantry-1", "infantry", 1, 4));
  });

  it("waits instead of loading where the unit stands, beside the transporter, or at the end of a path through it onto no unit, and refuses to load into a unit that is not a transporter", async () => {
    const { app } = start();
    expect((await request(app).get(loadPath("infantry-1"))).body.action.name).toBe("wait");
    expect((await request(app).get(loadPath("infantry-1", "terrain-062", "terrain-063"))).body.action.name).toBe("wait"); // through the apc, onto the road at (3, 4)
    expect(await loadOf(app, "infantry-2", "terrain-062", "terrain-077")).toBe(404); // through the apc, onto the recon
    expect(await unitOf(app, "infantry-1")).toEqual(unit("infantry-1", "infantry", 1, 4));
  });

  it("refuses a move onto a transporter whose transport definition does not allow the unit, and onto one that holds the most it can", async () => {
    const { app } = start();
    expect(await loadOf(app, "recon-1", "terrain-062")).toBe(404);
    expect(await loadOf(app, "infantry-2", "terrain-062")).toBe(200);

    await loadInto(app);

    expect(await loadOf(app, "infantry-2", "terrain-062")).toBe(404);
    expect((await request(app).post(loadPath("infantry-2", "terrain-062"))).status).toBe(409);
  });

  it("refuses to load on the turn of another player", async () => {
    const { app } = start();
    await request(app).post("/game/game-1/action/end-turn");
    expect(await loadOf(app, "infantry-1", "terrain-062")).toBe(404);
    expect((await loadInto(app)).status).toBe(409);
  });

  it("keeps a transported unit from moving or acting, even on its player's next turn, and off the map while the transporter moves, leaving the square it boarded from free", async () => {
    const { app } = start();
    await loadInto(app);
    await request(app).post("/game/game-1/unit/apc-1/action/move/terrain-063");
    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");

    expect(await unitOf(app, "infantry-1")).toMatchObject({ position: OFF_MAP_POSITION, moved: false, acted: false });
    expect(await unitOf(app, "apc-1")).toMatchObject({ position: { x: 3, y: 4 } });
    expect(await waitOf(app, "infantry-1")).toBe(404);
    expect(await waitOf(app, "infantry-1", "terrain-061")).toBe(404);
    expect(await waitOf(app, "recon-1", "terrain-062")).toBe(200);
  });

  it("lets the transporter move with the unit, then unload it next to the end of its path, as moved and acted, no longer held, in one request", async () => {
    const { app } = start();
    await loadInto(app);

    const res = await request(app).post("/game/game-1/unit/apc-1/action/transport/infantry-1/terrain-064/terrain-063"); // onto (4, 4), after a move onto the road at (3, 4)

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      move: { name: "move", move: { fuel: 69 } },
      action: {
        name: transport,
        unit: { identifier: { id: "apc-1" }, position: { x: 3, y: 4 }, moved: true, acted: true },
        target: { identifier: { id: "infantry-1" }, position: { x: 4, y: 4 }, moved: true, acted: true },
        transport: transportOf([]),
      },
    });
    expect(await unitOf(app, "apc-1")).toMatchObject({ position: { x: 3, y: 4 }, moved: true, acted: true });
    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");
    expect(await waitOf(app, "infantry-1")).toBe(200);
  });

  it("lets the transporter unload onto the square it moves off", async () => {
    const { app } = start();
    await loadInto(app);
    const res = await request(app).post("/game/game-1/unit/apc-1/action/transport/infantry-1/terrain-062/terrain-063"); // onto (2, 4), where the apc stood
    expect(res.status).toBe(200);
    expect(res.body.action.target.position).toEqual({ x: 2, y: 4 });
  });

  it("previews an unload without making it", async () => {
    const { app } = start();
    await loadInto(app);

    const res = await request(app).get("/game/game-1/unit/apc-1/action/transport/infantry-1/terrain-061");

    expect(res.status).toBe(200);
    expect(res.body.action.target).toMatchObject({ position: { x: 1, y: 4 }, moved: true, acted: true });
    expect(await transportsOf(app, "apc-1")).toContain("infantry-1 onto terrain-061");
  });

  it("lets the transporter unload once a turn, after which neither it nor the unloaded unit can move", async () => {
    const { app } = start();
    await loadInto(app);
    expect((await request(app).post("/game/game-1/unit/apc-1/action/transport/infantry-1/terrain-061")).status).toBe(200);

    expect(await transportsOf(app, "apc-1")).toEqual([]);
    expect(await waitOf(app, "apc-1", "terrain-063")).toBe(404);
    expect(await waitOf(app, "infantry-1")).toBe(404);
  });

  it("lists the unloads of one unit the transporter holds, when only the unit is given", async () => {
    const { app } = start();
    await loadInto(app);
    const res = await request(app).get("/game/game-1/unit/apc-1/action/transport/infantry-1");
    const idAt = await squareIdsOf(app);
    expect(res.body.map(({ action }: any) => idAt(action.target.position)).sort()).toEqual(["terrain-061", "terrain-063"]); // infantry-2 is on outpost-047 and the recon on terrain-077
  });

  it("refuses to unload a unit the transporter does not hold, and returns 404 for an unknown unit or terrain", async () => {
    const { app } = start();
    expect((await request(app).get("/game/game-1/unit/apc-1/action/transport/infantry-1/terrain-063")).status).toBe(404);
    expect((await request(app).post("/game/game-1/unit/apc-1/action/transport/infantry-1/terrain-063")).status).toBe(409);
    expect((await request(app).get("/game/game-1/unit/apc-1/action/transport/nope/terrain-063")).body).toEqual({ error: "nope not found" });
    expect((await request(app).get("/game/game-1/unit/apc-1/action/transport/infantry-1/nope")).body).toEqual({ error: "nope not found" });
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["unit", "move", "transport"].map((scope) => getScopeFileFromConfig(directory, scope, "object"));
    const before = files.map((file) => readFileSync(file, "utf8"));
    await loadInto(app);
    await request(app).post("/game/game-1/unit/apc-1/action/transport/infantry-1/terrain-061");
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
  });
});

describe("createApp joining", () => {
  const join = "join";

  /** A tank of player-1 at (`x`, `y`), with `health`, as the object file holds it. */
  const tank = (id: string, x: number, y: number, health: number) => ({
    identifier: { id, gameId: "game-1" },
    definition: { scope: "unit", name: "tank" },
    position: { x, y },
    moved: false,
    acted: false,
    health,
    playerId: "player-1",
    moveId: "move-1",
    attackIds: ["attack-1", "attack-2"],
  });

  /** The attacks of the tank `unitId`, with `cannon` rounds for its cannon and `gun` rounds for its machine gun, as the object file holds them. */
  const attacksOf = (unitId: string, cannon: number, gun: number) => [
    { identifier: { id: "attack-1", gameId: "game-1", unitId }, definition: { scope: "attack", name: "tank1" }, ammo: cannon },
    { identifier: { id: "attack-2", gameId: "game-1", unitId }, definition: { scope: "attack", name: "tank2" }, ammo: gun },
  ];

  /**
   * An app on a copy of the repo's config where the tank unit-1 at (3, 2) has 50 health, 60 fuel, 4 cannon rounds and 99 machine gun rounds, and next to it, the
   * damaged tank-2 of the same player is on the plain terrain-034 at (4, 2), with 30 health, no fuel, 3 cannon rounds and 40 machine gun rounds, and a recon of
   * the same player is on terrain-018 at (3, 1); `change` can edit the copy's objects first.
   */
  function start(change: (directory: string) => void = () => undefined) {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "unit", (units) => {
      units[0].health = 50;
    });
    editObjects(directory, "attack", (attacks) => {
      attacks[0].ammo = 4;
    });
    addObjects(directory, "unit", [tank("tank-2", 4, 2, 30), { ...tank("recon-1", 3, 1, 30), definition: { scope: "unit", name: "recon" }, attackIds: [] }]);
    addObjects(directory, "move", [{ identifier: { id: "move-1", gameId: "game-1", unitId: "tank-2" }, definition: { scope: "move", name: "tread" }, fuel: 0 }]);
    addObjects(directory, "attack", attacksOf("tank-2", 3, 40));
    change(directory);
    return { app: createApp({ appConfigPath: appConfig }), directory };
  }

  /** The URI of the join of unit-1 into the unit at the end of a move onto each of `terrainIds` in turn, or where it stands. */
  const joinPath = (...terrainIds: string[]) => `/game/game-1/unit/unit-1/action/move${terrainIds.map((terrainId) => `/${terrainId}`).join("")}`;
  const unitOf = async (app: ReturnType<typeof createApp>, id: string) => (await request(app).get(`/game/game-1/unit/${id}`)).body;

  it("previews a join at the end of a move onto the damaged tank without making it: the move leaves the tank on its square, and the join gives the damaged tank the sum of both", async () => {
    const { app } = start();

    const res = await request(app).get(joinPath("terrain-034"));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      move: { interrupted: false, unit: { identifier: { id: "unit-1" }, position: { x: 4, y: 2 }, moved: true }, move: { fuel: 59 } },
      action: {
        name: join,
        unit: { identifier: { id: "unit-1" } },
        target: { identifier: { id: "tank-2" }, health: 80, acted: true },
        move: { identifier: { unitId: "tank-2" }, fuel: 59 }, // the 59 the move left, not the 60 before it
        attacks: attacksOf("tank-2", 7, 99),
      },
    });
    expect(await unitOf(app, "unit-1")).toMatchObject({ position: { x: 3, y: 2 }, health: 50 });
    expect(await unitOf(app, "tank-2")).toMatchObject({ health: 30, acted: false });
  });

  it("joins the tank into the damaged tank in one request: the tank is gone, with its move and attacks, and the damaged tank holds the sum, as acted", async () => {
    const { app } = start();

    const res = await request(app).post(joinPath("terrain-034"));

    expect(res.status).toBe(200);
    expect((await request(app).get("/game/game-1/unit/unit-1")).status).toBe(404);
    expect((await request(app).get("/game/game-1/unit")).body.map(({ identifier }: any) => identifier.id).sort()).toEqual(["recon-1", "tank-2"]);
    expect(await unitOf(app, "tank-2")).toMatchObject({ position: { x: 4, y: 2 }, health: 80, acted: true });
    expect((await request(app).get("/game/game-1/unit/tank-2/move")).body).toMatchObject([{ fuel: 59 }]);
    expect((await request(app).get("/game/game-1/unit/tank-2/attack")).body).toEqual(attacksOf("tank-2", 7, 99));
  });

  it("joins nothing past full health", async () => {
    const { app } = start((directory) =>
      editObjects(directory, "unit", (units) => {
        units[0].health = 100;
      }),
    );
    expect((await request(app).post(joinPath("terrain-034"))).body.action.target.health).toBe(100);
  });

  it("waits instead of joining where the unit stands, or at the end of a path onto no unit, and refuses to join into a unit of another kind, or into one with full health, and saves nothing", async () => {
    const { app } = start();
    expect((await request(app).get(joinPath())).body.action.name).toBe("wait");
    expect((await request(app).get(joinPath("terrain-048"))).body.action.name).toBe("wait"); // onto the empty plain at (3, 3)
    expect((await request(app).get(joinPath("terrain-018"))).status).toBe(404); // onto the recon, which is no transporter
    expect(await unitOf(app, "unit-1")).toMatchObject({ position: { x: 3, y: 2 }, moved: false, acted: false });

    const full = start((directory) =>
      editObjects(directory, "unit", (units) => {
        units.find(({ identifier }) => identifier.id === "tank-2").health = 100;
      }),
    );
    expect((await request(full.app).get(joinPath("terrain-034"))).status).toBe(404);
    expect((await request(full.app).post(joinPath("terrain-034"))).status).toBe(409);
  });

  it("refuses to join on the turn of another player", async () => {
    const { app } = start();
    await request(app).post("/game/game-1/action/end-turn");
    expect((await request(app).get(joinPath("terrain-034"))).status).toBe(404);
    expect((await request(app).post(joinPath("terrain-034"))).status).toBe(409);
  });

  it("lets the joined tank neither move nor act until its player's next turn", async () => {
    const { app } = start();
    await request(app).post(joinPath("terrain-034"));
    expect((await request(app).get("/game/game-1/unit/tank-2/action/move")).status).toBe(404);
    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");
    expect((await request(app).get("/game/game-1/unit/tank-2/action/move")).status).toBe(200);
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["unit", "move", "attack"].map((scope) => getScopeFileFromConfig(directory, scope, "object"));
    const before = files.map((file) => readFileSync(file, "utf8"));
    await request(app).post(joinPath("terrain-034"));
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
  });
});

describe("createApp supplying", () => {
  const supplyAction = "supply";

  /** A unit of player-1 of the kind `definition` at (`x`, `y`), armed with a rifle, as the object file holds it. */
  const unit = (id: string, definition: string, x: number, y: number) => ({
    identifier: { id, gameId: "game-1" },
    definition: { scope: "unit", name: definition },
    position: { x, y },
    moved: false,
    acted: false,
    health: 100,
    playerId: "player-1",
    moveId: "move-1",
    attackIds: definition === "infantry" ? ["attack-1"] : [],
  });

  const supply = { identifier: { id: "supply-1", gameId: "game-1", unitId: "apc-1" }, definition: { scope: "supply", name: "apc" } };

  /**
   * An app on a copy of the repo's config where an apc with its supply is at (2, 4), with an infantry low on fuel and ammo on each side of it at (1, 4)
   * and (2, 3), and another at (4, 4), two squares away.
   */
  function start() {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...unit("apc-1", "apc", 2, 4), supplyId: "supply-1" }, unit("infantry-1", "infantry", 1, 4), unit("infantry-2", "infantry", 2, 3), unit("infantry-3", "infantry", 4, 4)]);
    addObjects(directory, "supply", [supply]);
    addObjects(directory, "move", ["apc-1", "infantry-1", "infantry-2", "infantry-3"].map((unitId) => ({ identifier: { id: "move-1", gameId: "game-1", unitId }, definition: { scope: "move", name: "foot" }, fuel: 10 })));
    addObjects(directory, "attack", ["infantry-1", "infantry-2", "infantry-3"].map((unitId) => ({ identifier: { id: "attack-1", gameId: "game-1", unitId }, definition: { scope: "attack", name: "infantry" }, ammo: 5 })));
    return createApp({ appConfigPath: appConfig });
  }

  /** The fuel of the move and the ammo of the rifle of the unit `id`. */
  const suppliesOf = async (app: ReturnType<typeof createApp>, id: string) => [
    (await request(app).get(`/game/game-1/unit/${id}/move/move-1`)).body.fuel,
    (await request(app).get(`/game/game-1/unit/${id}/attack/attack-1`)).body.ammo,
  ];

  it("lists the supply of the unit under it, apart from the supply action", async () => {
    const app = start();
    expect((await request(app).get("/game/game-1/unit/apc-1/supply")).body).toEqual([supply]);
    expect((await request(app).get("/game/game-1/unit/apc-1/supply/supply-1")).body).toEqual(supply);
    expect((await request(app).get("/game/game-1/unit/infantry-1/supply")).body).toEqual([]);
  });

  it("previews the supply of the units beside the unit, changing nothing", async () => {
    const app = start();

    const res = await request(app).get("/game/game-1/unit/apc-1/action/supply");

    expect(res.status).toBe(200);
    expect(res.body.action.name).toBe(supplyAction);
    expect(res.body.action.attacks.map(({ identifier, ammo }: any) => [identifier.unitId, ammo])).toEqual([["infantry-1", 99], ["infantry-2", 99]]);
    expect(res.body.action.moves.map(({ identifier, fuel }: any) => [identifier.unitId, fuel])).toEqual([["infantry-1", 99], ["infantry-2", 99]]);
    expect(await suppliesOf(app, "infantry-1")).toEqual([10, 5]);
  });

  it("fills up the fuel and ammo of the units beside the unit, as the unit's action: it cannot supply again", async () => {
    const app = start();

    expect((await request(app).post("/game/game-1/unit/apc-1/action/supply")).status).toBe(200);

    expect(await suppliesOf(app, "infantry-1")).toEqual([99, 99]);
    expect(await suppliesOf(app, "infantry-2")).toEqual([99, 99]);
    expect(await suppliesOf(app, "infantry-3")).toEqual([10, 5]);
    expect((await request(app).get("/game/game-1/unit/apc-1")).body).toMatchObject({ acted: true, moved: false });
    expect((await request(app).post("/game/game-1/unit/apc-1/action/supply")).status).toBe(409);
  });

  it("supplies the units beside the end of the path the unit moves along first, which can then act with full fuel and ammo", async () => {
    const app = start();

    const res = await request(app).post("/game/game-1/unit/apc-1/action/supply/terrain-063"); // after a move onto the road at (3, 4), beside infantry-3 alone

    expect(res.body.action.unit).toMatchObject({ position: { x: 3, y: 4 }, moved: true, acted: true });
    expect(await suppliesOf(app, "infantry-3")).toEqual([99, 99]);
    expect(await suppliesOf(app, "infantry-1")).toEqual([10, 5]);
    expect((await request(app).get("/game/game-1/unit/infantry-3")).body).toMatchObject({ moved: false, acted: false });
  });

  it("refuses the supply action of a unit with no supply", async () => {
    const app = start();
    expect((await request(app).get("/game/game-1/unit/infantry-1/action/supply")).status).toBe(404);
    expect((await request(app).post("/game/game-1/unit/infantry-1/action/supply")).status).toBe(409);
  });
});

describe("createApp creating maps and games", () => {
  /** The map definition of `name` in the repo's config. */
  const mapDefinitionOf = (name: string): any => JSON.parse(readFileSync(join(dirname(realAppConfig), "definition", "map.config.json"), "utf8")).find((map: any) => map.definition.name === name);
  /** Every square of the game of `gameId`: the static terrain of its map, then its outposts. */
  const squaresOf = async (app: ReturnType<typeof createApp>, gameId: string) => {
    const { mapId } = (await request(app).get(`/game/${gameId}`)).body;
    return [...(await request(app).get(`/map/${mapId}/terrain`)).body, ...(await request(app).get(`/game/${gameId}/outpost`)).body];
  };
  const withoutId = ({ identifier: _identifier, ...rest }: any) => rest;
  const byPosition = (a: any, b: any) => a.position.y - b.position.y || a.position.x - b.position.x;

  /** An app on a copy of the repo's config, whose only map is map-1, of Spann Island, and whose only game is game-1, on it. */
  function start() {
    const { directory, appConfig } = copyConfig();
    return { app: createApp({ appConfigPath: appConfig }), directory };
  }

  // GET and POST /action/new-map/the-circle
  describe("maps", () => {
    it("gives back the map that already exists for a map definition, and creates no terrain for it", async () => {
      const { app } = start();
      const before = await squaresOf(app, "game-1");

      const res = await request(app).post("/action/new-map/spann-island");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ name: "new-map", map: objectsOf("map")[0], terrain: [] });
      expect(await squaresOf(app, "game-1")).toEqual(before);
    });

    it("creates the map of a map definition that has none, with the next id, and gives back that map from then on", async () => {
      const { app } = start();

      const res = await request(app).post("/action/new-map/the-circle");
      const again = await request(app).post("/action/new-map/the-circle");

      expect(res.status).toBe(200);
      expect(res.body.map).toEqual({ identifier: { id: "map-2" }, definition: { scope: "map", name: "the-circle" } });
      expect((await request(app).get("/map/map-2")).body).toEqual(res.body.map);
      expect(again.body).toEqual({ name: "new-map", map: res.body.map, terrain: [] });
    });

    it("previews a new map without creating it", async () => {
      const { app } = start();
      const res = await request(app).get("/action/new-map/the-circle");
      expect(res.status).toBe(200);
      expect(res.body.map.identifier).toEqual({ id: "map-2" });
      expect(res.body.terrain.length).toBeGreaterThan(0);
      expect((await request(app).get("/map")).body).toEqual(objectsOf("map"));
    });

    it("covers every square of a new map once, with its static terrain or else the outposts of a game on it", async () => {
      const { app } = start();
      const { size } = mapDefinitionOf("the-circle");
      await request(app).post("/action/new-map/the-circle");
      const game = await request(app).post("/map/map-2/action/new-game/2-player");

      const squares = await squaresOf(app, game.body[0].game.identifier.id);

      expect(squares).toHaveLength(size.x * size.y);
      expect(new Set(squares.map(({ position: { x, y } }: any) => `${x},${y}`)).size).toBe(size.x * size.y);
    });

    it("lays the terrain the map definition lists, and the default terrain everywhere else", async () => {
      const { app } = start();
      const { defaultTerrain, terrain } = mapDefinitionOf("the-circle");
      await request(app).post("/action/new-map/the-circle");
      const game = await request(app).post("/map/map-2/action/new-game/2-player");

      const squares = (await squaresOf(app, game.body[0].game.identifier.id)).filter((square: any) => square.definition.scope === "terrain");

      for (const square of squares) {
        const listed = terrain.find(({ positions }: any) => positions.some(({ x, y }: any) => x === square.position.x && y === square.position.y));
        expect(square.definition, JSON.stringify(square.position)).toEqual(listed?.definition ?? defaultTerrain);
      }
    });

    it("asks for the name of the map, and refuses one that is not defined", async () => {
      const { app } = start();
      const unnamed = await request(app).post("/action/new-map");
      expect(unnamed.status).toBe(400);
      expect(unnamed.body).toEqual({ error: "Action new-map is missing an argument" });
      const unknown = await request(app).post("/action/new-map/nope");
      expect(unknown.status).toBe(409);
      expect(unknown.body).toEqual({ error: "Action new-map cannot be carried out" });
    });
  });

  // GET and POST /map/map-1/action/new-game/2-player
  describe("games", () => {
    it("creates a game of the game definition on the map, at the first turn of its first player, with the next id, and starts that turn right after it", async () => {
      const { app } = start();

      const res = await request(app).post("/map/map-1/action/new-game/2-player");

      expect(res.status).toBe(200);
      expect(res.body.map(({ name }: any) => name)).toEqual(["new-game", "start-turn"]);
      expect(res.body[0].game).toEqual({ identifier: { id: "game-2" }, definition: { scope: "game", name: "2-player" }, turn: 0, playerTurn: 0, mapId: "map-1" });
      expect(res.body[1].addFunds.player).toMatchObject({ identifier: { id: "player-1", gameId: "game-2" }, funds: 5000 }); // its 5 outposts
      expect((await request(app).get("/game/game-2")).body).toEqual(res.body[0].game);
    });

    it("previews a new game without creating it", async () => {
      const { app } = start();
      const res = await request(app).get("/map/map-1/action/new-game/2-player");
      expect(res.status).toBe(200);
      expect(res.body.players).toHaveLength(2);
      expect((await request(app).get("/game")).body).toEqual(objectsOf("game"));
    });

    it("gives the game the players of its map, in the order they first hold an outpost, with no funds but those of the start of the first player's turn", async () => {
      const { app } = start();
      await request(app).post("/map/map-1/action/new-game/2-player");

      const res = await request(app).get("/game/game-2/player");

      expect(res.body).toEqual(objectsOf("player").map((player) => ({ ...player, identifier: { ...player.identifier, gameId: "game-2" }, funds: player.order === 0 ? 5000 : 0 })));
    });

    it("gives the game the outposts of its map, held by its players, on the static terrain of the map", async () => {
      const { app } = start();
      await request(app).post("/map/map-1/action/new-game/2-player");

      const squares = await squaresOf(app, "game-2");

      expect(squares.filter((square: any) => square.definition.scope === "terrain")).toEqual(objectsOf("terrain"));
      expect(squares.filter((square: any) => square.definition.scope === "outpost").map(withoutId).sort(byPosition)).toEqual(objectsOf("outpost").map(withoutId).sort(byPosition));
    });

    it("places the units of its map for their players, each with the move, attacks and transport of its kind", async () => {
      const { app } = start();
      await request(app).post("/action/new-map/wrench-island");
      await request(app).post("/map/map-2/action/new-game/2-player");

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
        moveId: "move-1",
        attackIds: ["attack-1"],
      });
      expect(units.find(({ definition }: any) => definition.name === "tank")).toMatchObject({ attackIds: ["attack-1", "attack-2"] });
      expect(units.find(({ definition }: any) => definition.name === "lander")).toMatchObject({ position: { x: 6, y: 6 }, attackIds: [], transportId: "transport-1" });
    });

    it("places units that can move and act on their player's turn, and not on another's", async () => {
      const { app } = start();
      await request(app).post("/action/new-map/wrench-island");
      await request(app).post("/map/map-2/action/new-game/2-player");
      const units = (await request(app).get("/game/game-2/unit")).body;
      const squares = [...(await request(app).get("/map/map-2/terrain")).body, ...(await request(app).get("/game/game-2/outpost")).body];
      /** The statuses of the previews of the wait of `unit` at the end of a move onto each square next to it. */
      const waitsOf = async ({ identifier, position }: any) => {
        const next = squares.filter((square: any) => Math.abs(square.position.x - position.x) + Math.abs(square.position.y - position.y) === 1);
        return Promise.all(next.map(async (square: any) => (await request(app).get(`/game/game-2/unit/${identifier.id}/action/move/${square.identifier.id}`)).status));
      };

      expect(await waitsOf(units.find(({ playerId }: any) => playerId === "player-1"))).toContain(200);
      expect(await waitsOf(units.find(({ playerId }: any) => playerId === "player-2"))).not.toContain(200);
    });

    it("refuses a map whose players are more than the game definition allows", async () => {
      const { app } = start();
      await request(app).post("/action/new-map/black-hole");

      const refused = await request(app).post("/map/map-2/action/new-game/2-player");
      const accepted = await request(app).post("/map/map-2/action/new-game/4-player");

      expect(refused.status).toBe(409);
      expect(refused.body).toEqual({ error: "Action new-game cannot be carried out" });
      expect(accepted.status).toBe(200);
      expect((await request(app).get("/game")).body.map(({ identifier }: any) => identifier.id)).toEqual(["game-1", "game-2"]);
    });

    it("deals the players of a game of teams onto its teams by the order of their turns, passing over a full team, and those of a free-for-all onto none", async () => {
      const { app } = start();
      await request(app).post("/action/new-map/black-hole");

      await request(app).post("/map/map-2/action/new-game/2-vs-2");
      await request(app).post("/map/map-2/action/new-game/1-vs-3");
      await request(app).post("/map/map-2/action/new-game/2-vs-1-vs-1");
      await request(app).post("/map/map-2/action/new-game/4-player");

      expect((await request(app).get("/game/game-2/team")).body).toEqual([
        { identifier: { id: "team-1", gameId: "game-2" }, definition: { scope: "team", name: "2-player" }, playerIds: ["player-1", "player-3"] },
        { identifier: { id: "team-2", gameId: "game-2" }, definition: { scope: "team", name: "2-player" }, playerIds: ["player-2", "player-4"] },
      ]);
      expect((await request(app).get("/game/game-3/team")).body).toEqual([
        { identifier: { id: "team-1", gameId: "game-3" }, definition: { scope: "team", name: "1-player" }, playerIds: ["player-1"] },
        { identifier: { id: "team-2", gameId: "game-3" }, definition: { scope: "team", name: "3-player" }, playerIds: ["player-2", "player-3", "player-4"] },
      ]);
      expect((await request(app).get("/game/game-4/team")).body).toEqual([
        { identifier: { id: "team-1", gameId: "game-4" }, definition: { scope: "team", name: "2-player" }, playerIds: ["player-1", "player-4"] },
        { identifier: { id: "team-2", gameId: "game-4" }, definition: { scope: "team", name: "1-player" }, playerIds: ["player-2"] },
        { identifier: { id: "team-3", gameId: "game-4" }, definition: { scope: "team", name: "1-player" }, playerIds: ["player-3"] },
      ]);
      expect((await request(app).get("/game/game-5/team")).body).toEqual([]);
    });

    it("returns 404 for a map that does not exist, and refuses a game definition that does not", async () => {
      const { app } = start();
      const noMap = await request(app).post("/map/map-2/action/new-game/2-player");
      expect(noMap.status).toBe(404);
      expect(noMap.body).toEqual({ error: "Map map-2 not found" });
      const noGame = await request(app).post("/map/map-1/action/new-game/nope");
      expect(noGame.status).toBe(409);
      expect((await request(app).get("/game")).body).toEqual(objectsOf("game"));
    });

    it("asks for the name of the game, which it cannot list", async () => {
      const { app } = start();
      for (const method of ["get", "post"] as const) {
        const unnamed = await request(app)[method]("/map/map-1/action/new-game");
        expect(unnamed.status, method).toBe(400);
        expect(unnamed.body, method).toEqual({ error: "Action new-game is missing an argument" });
      }
    });

    it("is made on a map, not at the root of the server", async () => {
      const { app } = start();
      expect((await request(app).post("/action/new-game/2-player")).status).toBe(404);
      expect((await request(app).get("/game")).body).toEqual(objectsOf("game"));
    });
  });

  it("only changes the app's memory, not the object files", async () => {
    const { app, directory } = start();
    const files = ["map", "terrain", "game", "player", "outpost", "deploy", "unit", "move", "attack", "transport"].map((scope) => getScopeFileFromConfig(directory, scope, "object"));
    const before = files.map((file) => readFileSync(file, "utf8"));
    await request(app).post("/action/new-map/wrench-island");
    await request(app).post("/map/map-2/action/new-game/2-player");
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
  });
});

describe("createApp stealth", () => {
  /** Adds the sub `id` of `playerId` on the sea at (`x`, 0), with 60 fuel and 6 torpedoes, in stealth with the stealth "stealth-1" when it is `dived`. */
  const addSub = (directory: string, id: string, playerId: string, x: number, dived = false) => {
    const stealthId = dived ? { stealthId: "stealth-1" } : {};
    addObjects(directory, "unit", [{ identifier: { id, gameId: "game-1" }, definition: { scope: "unit", name: "sub" }, position: { x, y: 0 }, moved: false, acted: false, health: 100, playerId, moveId: "move-1", attackIds: ["attack-1"], ...stealthId }]);
    addObjects(directory, "move", [{ identifier: { id: "move-1", gameId: "game-1", unitId: id }, definition: { scope: "move", name: "sea" }, fuel: 60 }]);
    addObjects(directory, "attack", [{ identifier: { id: "attack-1", gameId: "game-1", unitId: id }, definition: { scope: "attack", name: "sub" }, ammo: 6 }]);
    addObjects(directory, "stealth", dived ? [{ identifier: { id: "stealth-1", gameId: "game-1", unitId: id }, definition: { scope: "stealth", name: "sub" } }] : []);
  };

  /** An app on a copy of the repo's config with the sub sub-1 of player-1, whose turn it is, at (`ours`, 0), and the dived sub sub-2 of player-2 at (`theirs`, 0). */
  const start = (ours = 1, theirs = 5) => {
    const { directory, appConfig } = copyConfig();
    addSub(directory, "sub-1", "player-1", ours);
    addSub(directory, "sub-2", "player-2", theirs, true);
    return createApp({ appConfigPath: appConfig });
  };

  const unitOf = async (app: ReturnType<typeof createApp>, id: string) => (await request(app).get(`/game/game-1/unit/${id}`)).body;

  it("takes a sub into stealth as its action, and out of it again on a later turn, holding a stealth in the meantime", async () => {
    const app = start();

    const dived = await request(app).post("/game/game-1/unit/sub-1/action/stealth");

    expect(dived.status).toBe(200);
    expect(dived.body.action).toMatchObject({ name: "stealth", unit: { identifier: { id: "sub-1" }, acted: true, stealthId: "stealth-1" }, stealth: { identifier: { id: "stealth-1", unitId: "sub-1" }, definition: { scope: "stealth", name: "sub" } } });
    expect((await request(app).get("/game/game-1/unit/sub-1/stealth")).body).toEqual([dived.body.action.stealth]);
    expect((await request(app).post("/game/game-1/unit/sub-1/action/stealth")).status).toBe(409); // it has acted

    await request(app).post("/game/game-1/action/end-turn");
    await request(app).post("/game/game-1/action/end-turn");
    const surfaced = await request(app).post("/game/game-1/unit/sub-1/action/stealth");

    expect(surfaced.status).toBe(200);
    expect(surfaced.body.action.unit).not.toHaveProperty("stealthId");
    expect((await request(app).get("/game/game-1/unit/sub-1/stealth")).body).toEqual([]);
  });

  it("spends the daily fuel of the stealth of a dived sub at the start of its player's turn: 5, in place of the 1 of a sub", async () => {
    const app = start();

    await request(app).post("/game/game-1/action/end-turn");

    expect((await request(app).get("/game/game-1/unit/sub-2/move/move-1")).body.fuel).toBe(55);
  });

  it("neither finds nor lists as the target of an attack a sub in stealth that none of the units of the attacker's player is next to", async () => {
    const app = start(1, 5);

    expect((await request(app).get("/game/game-1/unit/sub-1/action/attack")).body).toEqual([]);
    const res = await request(app).get("/game/game-1/unit/sub-1/action/attack/sub-2");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "sub-2 not found" });
  });

  it("attacks a sub in stealth that a unit of the attacker's player is already next to", async () => {
    const app = start(4, 5);

    const res = await request(app).post("/game/game-1/unit/sub-1/action/attack/sub-2");

    expect(res.status).toBe(200);
    expect(res.body.action).toMatchObject({ name: "attack", target: { identifier: { id: "sub-2" }, health: 45 } });
  });

  it("interrupts a move into a sub in stealth the player cannot see, and waits where the move stops in place of the action, with the move saved", async () => {
    const app = start(1, 5);
    const path = ["terrain-002", "terrain-003", "terrain-004", "terrain-005", "terrain-006"].join("/");

    const res = await request(app).post(`/game/game-1/unit/sub-1/action/stealth/${path}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ move: { interrupted: true, unit: { position: { x: 4, y: 0 } }, move: { fuel: 57 } }, action: { name: "wait", unit: { position: { x: 4, y: 0 }, acted: true } } });
    expect(await unitOf(app, "sub-1")).toMatchObject({ position: { x: 4, y: 0 }, moved: true, acted: true });
    expect(await unitOf(app, "sub-1")).not.toHaveProperty("stealthId");
  });
});

describe("createApp winning and losing", () => {
  /** A unit of the kind `name` and of `playerId` at (`x`, `y`), with `health`, its move and the attacks `attackIds`, as the object file holds it. */
  const unitOf = (id: string, name: string, playerId: string, x: number, y: number, health = 100, attackIds: string[] = []) => ({
    identifier: { id, gameId: "game-1" },
    definition: { scope: "unit", name },
    position: { x, y },
    moved: false,
    acted: false,
    health,
    playerId,
    moveId: "move-1",
    attackIds,
  });

  /** The cannon and machine gun of the tank `unitId`, full, as the object file holds them. */
  const tankAttacksOf = (unitId: string) => [
    { identifier: { id: "attack-1", gameId: "game-1", unitId }, definition: { scope: "attack", name: "tank1" }, ammo: 9 },
    { identifier: { id: "attack-2", gameId: "game-1", unitId }, definition: { scope: "attack", name: "tank2" }, ammo: 99 },
  ];

  const gameOf = async (app: ReturnType<typeof createApp>) => (await request(app).get("/game/game-1")).body;

  /** A third player of game-1, after player-2. */
  const player3 = { identifier: { id: "player-3", gameId: "game-1" }, definition: { scope: "player", name: "green-earth" }, order: 2, funds: 0, defeated: false };

  it("defeats the player whose headquarters is captured, as part of the capture: they are flagged as defeated, the capturer gets their outposts, and wins", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [{ ...unitOf("infantry-1", "infantry", "player-1", 12, 2), captureId: "capture-1" }]); // on outpost-042, the headquarters of player-2
    addObjects(directory, "capture", [{ identifier: { id: "capture-1", gameId: "game-1", unitId: "infantry-1" }, definition: { scope: "capture", name: "infantry" }, health: 10 }]);
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/unit/infantry-1/action/capture");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      action: {
        name: "capture",
        target: { identifier: { id: "outpost-042" }, playerId: "player-1" },
        loseHeadquarters: { name: "lose-headquarters", players: [{ identifier: { id: "player-2" }, defeated: true }], win: { definition: { name: "headquarters" }, playerId: "player-1", reason: "lose-headquarters" } },
        endGame: { name: "end-game", game: { winId: "win-1" }, win: { identifier: { id: "win-1" }, reason: "lose-headquarters" } },
      },
    });
    expect(Array.isArray(res.body)).toBe(false); // no end of the turn follows, since the game is over
    expect(await gameOf(app)).toMatchObject({ winId: "win-1" });
    expect((await request(app).get("/game/game-1/win/win-1")).body).toMatchObject({ definition: { scope: "win", name: "headquarters" }, playerId: "player-1", turn: 0, reason: "lose-headquarters" });
    expect((await request(app).get("/game/game-1/player/player-2")).body).toMatchObject({ defeated: true });
    expect((await request(app).get("/game/game-1/outpost/outpost-026")).body).toMatchObject({ playerId: "player-1" }); // a factory of player-2
  });

  it("refuses every action once the game is over, and changes nothing", async () => {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "game", (games) => {
      games[0].winId = "win-1";
    });
    const app = createApp({ appConfigPath: appConfig });

    expect((await request(app).get("/game/game-1/action/end-turn")).status).toBe(404);
    expect((await request(app).post("/game/game-1/action/end-turn")).status).toBe(409);
    expect((await request(app).post("/game/game-1/unit/unit-1/action/move")).status).toBe(409);
    expect(await gameOf(app)).toMatchObject({ turn: 0, playerTurn: 0, winId: "win-1" });
  });

  it("defeats the player whose last unit an attack destroys, as part of the attack: they are flagged as defeated, their outposts are left to no player, and the attacker wins", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [unitOf("recon-2", "recon", "player-2", 4, 2, 30)]); // the only unit of player-2
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/unit/unit-1/action/attack/recon-2");

    expect(res.body).toMatchObject({ action: { name: "attack", loseUnits: { name: "lose-units", players: [{ identifier: { id: "player-2" }, defeated: true }], win: { definition: { name: "units" }, playerId: "player-1", reason: "lose-units" } }, endGame: { name: "end-game", game: { winId: "win-1" } } } });
    expect(Array.isArray(res.body)).toBe(false); // no end of the turn follows, since the game is over
    expect(await gameOf(app)).toMatchObject({ winId: "win-1" });
    expect((await request(app).get("/game/game-1/player/player-2")).body).toMatchObject({ defeated: true });
    expect((await request(app).get("/game/game-1/outpost/outpost-026")).body).not.toHaveProperty("playerId"); // a factory of player-2
  });

  it("defeats the attacker's player when a counterattack destroys their last unit, and the target's player wins", async () => {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "unit", (units) => {
      units[0].health = 10;
    });
    addObjects(directory, "unit", [unitOf("tank-2", "tank", "player-2", 4, 2, 100, ["attack-1", "attack-2"])]);
    addObjects(directory, "attack", tankAttacksOf("tank-2"));
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/unit/unit-1/action/attack/tank-2");

    expect(res.body).toMatchObject({ action: { unit: { identifier: { id: "unit-1" } }, loseUnits: { name: "lose-units", players: [{ identifier: { id: "player-1" } }], win: { playerId: "player-2", reason: "lose-units" } }, endGame: { name: "end-game", game: { winId: "win-1" } } } });
    expect(res.body.action.unit.health).toBeLessThanOrEqual(0);
    expect(await gameOf(app)).toMatchObject({ winId: "win-1" });
  });

  it("ends the turn of a player defeated on their own turn while others play on, starts the turn of the next, and skips them from then on", async () => {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "unit", (units) => {
      units[0].health = 10;
    });
    addObjects(directory, "player", [player3]); // with no units, and never defeated for it
    addObjects(directory, "unit", [unitOf("tank-2", "tank", "player-2", 4, 2, 100, ["attack-1", "attack-2"])]);
    addObjects(directory, "attack", tankAttacksOf("tank-2"));
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/unit/unit-1/action/attack/tank-2");

    expect(res.body.slice(1).map(({ name }: any) => name)).toEqual(["end-turn", "start-turn", "save-game"]);
    expect(res.body[0].action.loseUnits.players).toMatchObject([{ identifier: { id: "player-1" }, defeated: true }]);
    expect(await gameOf(app)).toMatchObject({ playerTurn: 1 });
    expect(await gameOf(app)).not.toHaveProperty("winId");
    for (const playerTurn of [2, 1]) {
      await request(app).post("/game/game-1/action/end-turn");
      expect((await gameOf(app)).playerTurn).toBe(playerTurn);
    }
  });

  it("defeats the player whose last unit runs out of fuel at the start of their turn, and the other wins", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "unit", [unitOf("fighter-2", "fighter", "player-2", 0, 0)]); // the only unit of player-2
    addObjects(directory, "move", [{ identifier: { id: "move-1", gameId: "game-1", unitId: "fighter-2" }, definition: { scope: "move", name: "air" }, fuel: 4 }]);
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/action/end-turn");

    expect(res.body.map(({ name }: any) => name)).toEqual(["end-turn", "start-turn", "save-game"]);
    expect(Object.keys(res.body[1])).toEqual(["name", "spendFuel", "loseFuel", "endGame"]);
    expect(res.body[1].loseFuel).toMatchObject({ players: [{ identifier: { id: "player-2" }, defeated: true }], win: { definition: { name: "units" }, playerId: "player-1", reason: "lose-fuel" } });
    expect(res.body[1].endGame).toMatchObject({ name: "end-game", game: { winId: "win-1" }, win: { identifier: { id: "win-1" }, reason: "lose-fuel" } });
    expect(await gameOf(app)).toMatchObject({ winId: "win-1" });
  });

  /** Adds a fighter of player-2 at (0, 0), their only unit, with fuel for less than a day. */
  const addCrashingFighter = (directory: string) => {
    addObjects(directory, "unit", [unitOf("fighter-2", "fighter", "player-2", 0, 0)]);
    addObjects(directory, "move", [{ identifier: { id: "move-1", gameId: "game-1", unitId: "fighter-2" }, definition: { scope: "move", name: "air" }, fuel: 4 }]);
  };

  it("ends the turn of a player whose last unit runs out of fuel at the start of their turn while others play on, and starts the turn of the next", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "player", [player3]);
    addCrashingFighter(directory);
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/action/end-turn");

    expect(res.body.map(({ name }: any) => name)).toEqual(["end-turn", "start-turn", "end-turn", "start-turn", "save-game", "save-game"]);
    expect(res.body[1].loseFuel).toMatchObject({ players: [{ identifier: { id: "player-2" }, defeated: true }] });
    expect(res.body[1].loseFuel).not.toHaveProperty("win");
    expect(res.body[2]).toMatchObject({ game: { turn: 0, playerTurn: 2 } });
    expect(res.body[3].addFunds).toMatchObject({ player: { identifier: { id: "player-3" } } });
    expect(await gameOf(app)).toMatchObject({ turn: 0, playerTurn: 2 });
    expect(await gameOf(app)).not.toHaveProperty("winId");
  });

  it("ends the turn of the next player after a resignation, once the start of their turn defeats them by their fuel", async () => {
    const { directory, appConfig } = copyConfig();
    addObjects(directory, "player", [player3, { ...player3, identifier: { id: "player-4", gameId: "game-1" }, definition: { scope: "player", name: "yellow-comet" }, order: 3 }]);
    addCrashingFighter(directory);
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/action/resign");

    expect(res.body.map(({ name }: any) => name)).toEqual(["resign", "end-turn", "start-turn", "end-turn", "start-turn", "save-game", "save-game"]);
    expect(res.body[2].loseFuel).toMatchObject({ players: [{ identifier: { id: "player-2" }, defeated: true }] });
    expect(await gameOf(app)).toMatchObject({ turn: 0, playerTurn: 2 });
  });

  it("ends the game once its turns run out, with a draw when the players hold as many outposts, and starts no turn after it", async () => {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "game", (games) => {
      games[0].turn = 99; // the last day of the 100 of a 2-player game
      games[0].playerTurn = 1;
    });
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/action/end-turn");

    expect(res.body.map(({ name }: any) => name)).toEqual(["end-turn", "save-game"]); // both players hold five outposts
    expect(res.body[0].loseTurns).toMatchObject({ name: "lose-turns", win: { definition: { scope: "win", name: "turns" }, turn: 100, reason: "lose-turns" } });
    expect(res.body[0].endGame).toMatchObject({ name: "end-game", game: { turn: 100, winId: "win-1" }, win: { definition: { scope: "win", name: "turns" }, turn: 100, reason: "lose-turns" } });
    expect(res.body[0].endGame.win).not.toHaveProperty("playerId");
    expect((await request(app).get("/game/game-1/win")).body).toHaveLength(1);
  });

  it("gives the game to the player who holds the most outposts once its turns run out", async () => {
    const { directory, appConfig } = copyConfig();
    editObjects(directory, "game", (games) => {
      games[0].turn = 99;
      games[0].playerTurn = 1;
    });
    editObjects(directory, "outpost", (outposts) => {
      outposts.find(({ playerId }: any) => playerId === undefined).playerId = "player-2";
    });
    const app = createApp({ appConfigPath: appConfig });

    const res = await request(app).post("/game/game-1/action/end-turn");

    expect(res.body[0].endGame).toMatchObject({ name: "end-game", win: { playerId: "player-2" } });
  });
});

describe("createApp saving", () => {
  /** What the object file of `scope` holds in a config directory made by `copyConfig`. */
  const savedOf = (directory: string, scope: string): any[] => JSON.parse(readFileSync(getScopeFileFromConfig(directory, scope, "object"), "utf8"));

  it("writes the objects of the game to their object files after the end of its turn, once every action that follows it is carried out, before it responds", async () => {
    const { directory, appConfig } = copyConfig();
    const app = createApp({ appConfigPath: appConfig });

    await request(app).get("/game/game-1/action/end-turn");
    expect(savedOf(directory, "game")[0]).toMatchObject({ turn: 0, playerTurn: 0 });

    const res = await request(app).post("/game/game-1/action/end-turn");

    expect(res.body.at(-1)).toEqual({ name: "save-game", gameId: "game-1" });
    expect(savedOf(directory, "game")[0]).toMatchObject({ turn: 0, playerTurn: 1 });
    expect(savedOf(directory, "player")[1]).toMatchObject({ identifier: { id: "player-2" }, funds: 5000 });
  });

  it("writes the objects of its game alone after the end of a turn: another game, and a map made since, stay in memory until a shutdown", async () => {
    const { directory, appConfig } = copyConfig();
    const app = createApp({ appConfigPath: appConfig });
    await request(app).post("/action/new-map/black-hole");
    await request(app).post("/map/map-2/action/new-game/2-vs-2");

    await request(app).post("/game/game-1/action/end-turn");

    expect(savedOf(directory, "game")).toMatchObject([{ identifier: { id: "game-1" }, turn: 0, playerTurn: 1 }]);
    expect(savedOf(directory, "map").map(({ identifier }) => identifier.id)).toEqual(["map-1"]);
    expect(savedOf(directory, "player").map(({ identifier }) => identifier.gameId)).not.toContain("game-2");
  });

  it("keeps what it wrote for a game when the end of the turn of another writes that one", async () => {
    const { directory, appConfig } = copyConfig();
    const app = createApp({ appConfigPath: appConfig });
    await request(app).post("/action/new-map/black-hole");
    await request(app).post("/map/map-2/action/new-game/2-vs-2");
    await request(app).post("/game/game-1/action/end-turn");

    await request(app).post("/game/game-2/action/end-turn");

    expect(savedOf(directory, "game")).toMatchObject([{ identifier: { id: "game-1" }, playerTurn: 1 }, { identifier: { id: "game-2" }, playerTurn: 1 }]);
    expect(savedOf(directory, "map").map(({ identifier }) => identifier.id)).toEqual(["map-1"]);
  });

  it("writes nothing after any other action until a shutdown, which writes every object and returns the save within it", async () => {
    const { directory, appConfig } = copyConfig();
    const app = createApp({ appConfigPath: appConfig });

    await request(app).post("/action/new-map/black-hole");
    expect(savedOf(directory, "map")).toHaveLength(1);

    const res = await request(app).post("/action/shutdown");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: "shutdown", saveAll: { name: "save-all" } });
    expect(savedOf(directory, "map").map(({ identifier }) => identifier.id)).toEqual(["map-1", "map-2"]);
    expect(savedOf(directory, "terrain").some(({ identifier }) => identifier.mapId === "map-2")).toBe(true);
  });

  it("starts again on what it wrote, as it was left", async () => {
    const { appConfig } = copyConfig();
    const app = createApp({ appConfigPath: appConfig });
    await request(app).post("/action/new-map/black-hole");
    await request(app).post("/map/map-2/action/new-game/2-vs-2");
    await request(app).post("/action/shutdown");

    const again = createApp({ appConfigPath: appConfig });

    expect((await request(again).get("/game/game-2/team")).body).toEqual((await request(app).get("/game/game-2/team")).body);
    expect((await request(again).get("/game/game-2/unit")).body).toEqual((await request(app).get("/game/game-2/unit")).body);
  });

  it("shuts down once the response to a shutdown is sent, with every object written first, and never on its preview", async () => {
    const { directory, appConfig } = copyConfig();
    const written: number[] = [];
    let shut: () => void = () => undefined;
    const shutdown = new Promise<void>((resolve) => {
      shut = resolve;
    });
    const app = createApp({
      appConfigPath: appConfig,
      onShutdown: () => {
        written.push(savedOf(directory, "map").length);
        shut();
      },
    });
    await request(app).post("/action/new-map/black-hole");

    expect((await request(app).get("/action/shutdown")).body).toEqual({ name: "shutdown", saveAll: { name: "save-all" } });
    expect(written).toEqual([]);

    await request(app).post("/action/shutdown");
    await shutdown;

    expect(written).toEqual([2]);
  });
});
