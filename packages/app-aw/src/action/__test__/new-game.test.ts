import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  Id,
  ObjectService,
} from "@tac-tics/api";
import type {
  AttackDefinition,
  GameDefinition,
  GameObject,
  MapDefinition,
  MapObject,
  NewGameActionInput,
  OutpostDefinition,
  TeamDefinition,
  UnitDefinition,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { NEW_GAME_ACTION, NewGameActionHandlerImpl } from "../new-game";
import { executePlan } from "./execute";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

/** The game definition `name` for up to `playersMax` players, on a team of each of the team definitions `teams`, or a free-for-all when there are none. */
const gameDefinition = (name: string, playersMax: number, teams: string[] = []): GameDefinition => ({
  definition: key("game", name),
  turnsMax: 100,
  playersMax,
  unitsMax: 50,
  teams: teams.map((team) => key("team", team)),
});

const teamDefinition = (name: string, playersMax: number): TeamDefinition => ({ definition: key("team", name), playersMax });

const attackDefinition = (name: string, ammoMax: number): AttackDefinition => ({
  definition: key("attack", name),
  ammoMax,
  rangeMin: 1,
  rangeMax: 1,
  damage: [],
});

const kind = (name: string, fuelMax: number, attacks: string[], transport?: string, supply?: string): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 1000,
  fuelMax,
  fuelDaily: 0,
  moveMax: 3,
  move: key("move", name === "apc" ? "tread" : "foot"),
  ignoreDefense: false,
  attacks: attacks.map((attack) => key("attack", attack)),
  capture: undefined,
  transport: transport === undefined ? undefined : key("transport", transport),
  supply: supply === undefined ? undefined : key("supply", supply),
  stealth: undefined,
});

const outpostDefinition = (name: string, deploy?: string): OutpostDefinition => ({
  definition: key("outpost", name),
  defense: 3,
  headquarters: false,
  deploy: deploy === undefined ? undefined : key("deploy", deploy),
  repair: undefined,
});

type Placements = Pick<MapDefinition, "outposts" | "units">;

const mapDefinition = (name: string, { outposts, units }: Placements): MapDefinition => ({
  definition: key("map", name),
  size: { x: 5, y: 2 },
  defaultTerrain: key("terrain", "sea"),
  terrain: [],
  outposts,
  units,
});

const outposts = (name: string, player: string | undefined, ...positions: [number, number][]) => ({
  definition: key("outpost", name),
  positions: positions.map(([x, y]) => ({ x, y })),
  player: player === undefined ? undefined : key("player", player),
});

const units = (name: string, player: string, ...positions: [number, number][]) => ({
  definition: key("unit", name),
  positions: positions.map(([x, y]) => ({ x, y })),
  player: key("player", player),
});

/**
 * A duel between Blue Moon, who holds the headquarters at (4, 0) and the apc at (3, 0), and Orange Star, who holds the
 * headquarters at (0, 0), the factory at (0, 1) and the infantry at (1, 0) and (1, 1). Nobody holds the cities at (2, 0) and (2, 1).
 */
const duel = mapDefinition("duel", {
  outposts: [outposts("headquarters", "blue-moon", [4, 0]), outposts("headquarters", "orange-star", [0, 0]), outposts("city", undefined, [2, 0], [2, 1]), outposts("factory", "orange-star", [0, 1])],
  units: [units("infantry", "orange-star", [1, 0], [1, 1]), units("apc", "blue-moon", [3, 0])],
});

const definitions: Definition[] = [
  gameDefinition("2-player", 2),
  gameDefinition("4-player", 4),
  gameDefinition("1-vs-2", 3, ["1-player", "2-player"]),
  gameDefinition("2-vs-2", 4, ["2-player", "2-player"]),
  gameDefinition("1-vs-1-vs-1", 3, ["1-player", "1-player", "1-player"]),
  gameDefinition("1-vs-1", 3, ["1-player", "1-player"]),
  gameDefinition("unknown-team", 4, ["1-player", "nope"]),
  ...["orange-star", "blue-moon", "green-earth"].map((name) => ({ definition: key("player", name) })),
  teamDefinition("1-player", 1),
  teamDefinition("2-player", 2),
  attackDefinition("rifle", 9),
  attackDefinition("cannon", 9),
  attackDefinition("machine-gun", 99),
  kind("infantry", 99, ["rifle"]),
  kind("tank", 60, ["cannon", "machine-gun"]),
  kind("apc", 70, [], "apc", "apc"),
  kind("artillery", 50, ["cannon", "missing"]), // an attack that is not defined
  outpostDefinition("headquarters"),
  outpostDefinition("city"),
  outpostDefinition("factory", "factory"),
  duel,
  mapDefinition("trio", { outposts: [outposts("headquarters", "orange-star", [0, 0]), outposts("headquarters", "blue-moon", [4, 0]), outposts("headquarters", "green-earth", [2, 1])], units: [] }),
  mapDefinition("tanks", { outposts: [], units: [units("tank", "orange-star", [0, 0], [1, 0])] }),
  mapDefinition("neutral", { outposts: [outposts("city", undefined, [0, 0])], units: [] }),
  mapDefinition("stranger", { outposts: [outposts("headquarters", "orange-star", [0, 0]), outposts("headquarters", "black-hole", [4, 0])], units: [] }),
  mapDefinition("unknown-unit", { outposts: [outposts("headquarters", "orange-star", [0, 0])], units: [units("nope", "orange-star", [1, 0])] }),
  mapDefinition("unknown-attack", { outposts: [outposts("headquarters", "orange-star", [0, 0])], units: [units("artillery", "orange-star", [1, 0])] }),
  mapDefinition("unknown-outpost", { outposts: [outposts("headquarters", "orange-star", [0, 0]), outposts("silo", "orange-star", [1, 0])], units: [] }),
];

const mapOf = (id: string, name: string): MapObject => ({ identifier: { id }, definition: key("map", name) });

const maps = [
  mapOf("map-1", "duel"),
  mapOf("map-2", "trio"),
  mapOf("map-3", "tanks"),
  mapOf("map-4", "neutral"),
  mapOf("map-5", "stranger"),
  mapOf("map-6", "unknown-unit"),
  mapOf("map-7", "unknown-attack"),
  mapOf("map-8", "unknown-outpost"),
  mapOf("map-9", "gone"), // a map whose definition is not defined
];

const gameOf = (id: string): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 3, playerTurn: 1, mapId: "map-1", winId: undefined });

/**
 * A definition service that knows `definitions`, and an object service that holds `games` and remembers every save, in order.
 */
function createWorld(games: GameObject[] = [gameOf("game-1")]) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };

  const saves: { scope: string; object: unknown }[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll<O extends BaseObject<Id>>(scope: string) {
      if (scope !== "game") {
        unexpected(`loadAll in the scope "${scope}"`);
      }
      return new Map(games.map((game) => [game.identifier, game])) as unknown as Map<O["identifier"], O>;
    },
    loadAllFromGame: () => unexpected("loadAllFromGame"),
    load: (scope) => unexpected(`load in the scope "${scope}"`),
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push({ scope, object });
      return object.identifier;
    },
  };

  return { handler: new NewGameActionHandlerImpl(objectService, definitionService), saves };
}

/** A new game of `target` on the map of `mapId` in `maps`. */
const actionInput = (mapId = "map-1", target = key("game", "2-player")): NewGameActionInput => ({ name: NEW_GAME_ACTION, map: maps.find(({ identifier }) => identifier.id === mapId)!, target });

const planOf = (mapId = "map-1", target = key("game", "2-player")) => createWorld().handler.plan(actionInput(mapId, target));

describe("NEW_GAME_ACTION", () => {
  it("is the action named new-game", () => {
    expect(NEW_GAME_ACTION).toBe("new-game");
  });
});

describe("NewGameActionHandlerImpl", () => {
  describe("plan", () => {
    describe("the game", () => {
      it("is of the game definition, on the map, at the first turn of the first player, with the next id", () => {
        expect(planOf()).toMatchObject({
          game: { identifier: { id: "game-2" }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "map-1" },
        });
      });

      it("has the first id when there are no games", () => {
        expect(createWorld([]).handler.plan(actionInput())?.game.identifier).toEqual({ id: "game-1" });
      });
    });

    describe("the players", () => {
      it("are the players of the outposts and units of the map, in the order they first hold one, with no funds", () => {
        expect(planOf()?.players).toEqual([
          { identifier: { id: "player-1", gameId: "game-2" }, definition: key("player", "blue-moon"), order: 0, funds: 0, defeated: false },
          { identifier: { id: "player-2", gameId: "game-2" }, definition: key("player", "orange-star"), order: 1, funds: 0, defeated: false },
        ]);
      });

      it("can be fewer than the game definition allows", () => {
        expect(planOf("map-1", key("game", "4-player"))?.players).toHaveLength(2);
      });

      it("are refused when there are more than the game definition allows", () => {
        expect(planOf("map-2")).toBeUndefined();
        expect(planOf("map-2", key("game", "4-player"))?.players).toHaveLength(3);
      });

      it("are refused when the map has none", () => {
        expect(planOf("map-4")).toBeUndefined();
      });

      it("are refused when one is not defined", () => {
        expect(planOf("map-5")).toBeUndefined();
      });

      it("can be the players of units alone", () => {
        expect(planOf("map-3")?.players.map(({ definition }) => definition)).toEqual([key("player", "orange-star")]);
      });
    });

    describe("the teams", () => {
      it("are none in a free-for-all, whose game definition names no team definition", () => {
        expect(planOf()?.teams).toEqual([]);
      });

      it("are dealt the players by the order of their turns, one onto each team the game definition names in turn, which leaves the order as it is", () => {
        expect(planOf("map-2", key("game", "2-vs-2"))?.teams).toEqual([
          { identifier: { id: "team-1", gameId: "game-2" }, definition: key("team", "2-player"), playerIds: ["player-1", "player-3"] },
          { identifier: { id: "team-2", gameId: "game-2" }, definition: key("team", "2-player"), playerIds: ["player-2"] },
        ]);
      });

      it("are passed over once they hold the players of their team definition", () => {
        expect(planOf("map-2", key("game", "1-vs-2"))?.teams).toEqual([
          { identifier: { id: "team-1", gameId: "game-2" }, definition: key("team", "1-player"), playerIds: ["player-1"] },
          { identifier: { id: "team-2", gameId: "game-2" }, definition: key("team", "2-player"), playerIds: ["player-2", "player-3"] },
        ]);
      });

      it("are left out when no player is dealt onto them", () => {
        expect(planOf("map-1", key("game", "1-vs-1-vs-1"))?.teams.map(({ playerIds }) => playerIds)).toEqual([["player-1"], ["player-2"]]);
      });

      it("are refused when the players are more than they hold", () => {
        expect(planOf("map-2", key("game", "1-vs-1"))).toBeUndefined();
      });

      it("are refused when a team definition the game definition names is not defined", () => {
        expect(planOf("map-1", key("game", "unknown-team"))).toBeUndefined();
      });
    });

    describe("the outposts", () => {
      it("are every outpost of the map, in order, held by the player of the game who holds it on the map, with a deploy only when their kind deploys units", () => {
        expect(planOf()?.outposts).toEqual([
          { identifier: { id: "outpost-1", gameId: "game-2" }, definition: key("outpost", "headquarters"), position: { x: 4, y: 0 }, playerId: "player-1", deployId: undefined },
          { identifier: { id: "outpost-2", gameId: "game-2" }, definition: key("outpost", "headquarters"), position: { x: 0, y: 0 }, playerId: "player-2", deployId: undefined },
          { identifier: { id: "outpost-3", gameId: "game-2" }, definition: key("outpost", "city"), position: { x: 2, y: 0 }, playerId: undefined, deployId: undefined },
          { identifier: { id: "outpost-4", gameId: "game-2" }, definition: key("outpost", "city"), position: { x: 2, y: 1 }, playerId: undefined, deployId: undefined },
          { identifier: { id: "outpost-5", gameId: "game-2" }, definition: key("outpost", "factory"), position: { x: 0, y: 1 }, playerId: "player-2", deployId: "deploy-1" },
        ]);
      });

      it("are refused when one is not defined", () => {
        expect(planOf("map-8")).toBeUndefined();
      });
    });

    describe("the deploys", () => {
      it("are a deploy of the deploy definition of each outpost whose kind deploys units, held by the outpost", () => {
        expect(planOf()?.deploys).toEqual([{ identifier: { id: "deploy-1", gameId: "game-2", outpostId: "outpost-5" }, definition: key("deploy", "factory") }]);
      });

      it("are none when no outpost deploys units", () => {
        expect(planOf("map-2", key("game", "4-player"))?.deploys).toEqual([]);
      });
    });

    describe("the units", () => {
      it("are every unit of the map, in order, of the player of the game who holds it on the map, at full health, neither moved nor acted", () => {
        expect(planOf()?.units).toEqual([
          {
            identifier: { id: "unit-1", gameId: "game-2" },
            definition: key("unit", "infantry"),
            position: { x: 1, y: 0 },
            moved: false,
            acted: false,
            health: 100,
            playerId: "player-2",
            moveId: "move-1",
            attackIds: ["attack-1"],
            transportId: undefined,
          },
          {
            identifier: { id: "unit-2", gameId: "game-2" },
            definition: key("unit", "infantry"),
            position: { x: 1, y: 1 },
            moved: false,
            acted: false,
            health: 100,
            playerId: "player-2",
            moveId: "move-1",
            attackIds: ["attack-1"],
            transportId: undefined,
          },
          {
            identifier: { id: "unit-3", gameId: "game-2" },
            definition: key("unit", "apc"),
            position: { x: 3, y: 0 },
            moved: false,
            acted: false,
            health: 100,
            playerId: "player-1",
            moveId: "move-1",
            attackIds: [],
            transportId: "transport-1",
            supplyId: "supply-1",
            stealthId: undefined,
          },
        ]);
      });

      it("each have a move of their kind, with its fuel full", () => {
        expect(planOf()?.moves).toEqual([
          { identifier: { id: "move-1", gameId: "game-2", unitId: "unit-1" }, definition: key("move", "foot"), fuel: 99 },
          { identifier: { id: "move-1", gameId: "game-2", unitId: "unit-2" }, definition: key("move", "foot"), fuel: 99 },
          { identifier: { id: "move-1", gameId: "game-2", unitId: "unit-3" }, definition: key("move", "tread"), fuel: 70 },
        ]);
      });

      it("each have the attacks of their kind, in order, with their ammo full", () => {
        expect(planOf("map-3")?.attacks).toEqual([
          { identifier: { id: "attack-1", gameId: "game-2", unitId: "unit-1" }, definition: key("attack", "cannon"), ammo: 9 },
          { identifier: { id: "attack-2", gameId: "game-2", unitId: "unit-1" }, definition: key("attack", "machine-gun"), ammo: 99 },
          { identifier: { id: "attack-1", gameId: "game-2", unitId: "unit-2" }, definition: key("attack", "cannon"), ammo: 9 },
          { identifier: { id: "attack-2", gameId: "game-2", unitId: "unit-2" }, definition: key("attack", "machine-gun"), ammo: 99 },
        ]);
      });

      it("have a transport, holding no units, only when their kind transports", () => {
        expect(planOf()?.transports).toEqual([{ identifier: { id: "transport-1", gameId: "game-2", unitId: "unit-3" }, definition: key("transport", "apc"), unitIds: [] }]);
        expect(planOf("map-3")?.transports).toEqual([]);
      });

      it("have a supply only when their kind supplies", () => {
        expect(planOf()?.supplies).toEqual([{ identifier: { id: "supply-1", gameId: "game-2", unitId: "unit-3" }, definition: key("supply", "apc") }]);
        expect(planOf("map-3")?.supplies).toEqual([]);
      });

      it("are refused when one is not defined", () => {
        expect(planOf("map-6")).toBeUndefined();
      });

      it("are refused when one of the attacks of one is not defined", () => {
        expect(planOf("map-7")).toBeUndefined();
      });
    });

    describe("what is created", () => {
      it("is refused for a game that is not defined", () => {
        expect(planOf("map-1", key("game", "nope"))).toBeUndefined();
      });

      it("is refused for the definition of something that is not a game", () => {
        expect(planOf("map-1", key("player", "orange-star"))).toBeUndefined();
      });

      it("is refused on a map whose definition is not defined", () => {
        expect(planOf("map-9")).toBeUndefined();
      });
    });

    it("saves nothing", () => {
      const { handler, saves } = createWorld();
      handler.plan(actionInput());
      expect(saves).toEqual([]);
    });
  });

  describe("preview", () => {
    it("gives everything in the game, and saves nothing", () => {
      const { handler, saves } = createWorld();
      const plan = handler.plan(actionInput())!;
      expect(handler.preview(plan)).toEqual(plan);
      expect(saves).toEqual([]);
    });
  });

  describe("execute", () => {
    it("gives the result of the preview, with the definition of the new game, once committed", () => {
      const { handler } = createWorld();
      const plan = handler.plan(actionInput())!;
      expect(executePlan(createWorld().handler, plan)).toEqual({ ...handler.preview(plan), name: NEW_GAME_ACTION });
    });

    it("saves the players, the outposts with their deploys, the units with their moves, attacks, transports and supplies, then the game last", () => {
      const { handler, saves } = createWorld();
      executePlan(handler, handler.plan(actionInput())!);
      expect(saves.map(({ scope }) => scope)).toEqual(["player", "player", "outpost", "outpost", "outpost", "outpost", "outpost", "deploy", "unit", "unit", "unit", "move", "move", "move", "attack", "attack", "transport", "supply", "game"]);
      expect(saves.at(-1)?.object).toMatchObject({ identifier: { id: "game-2" } });
    });

    it("saves the teams right after the players", () => {
      const { handler, saves } = createWorld();
      executePlan(handler, handler.plan(actionInput("map-2", key("game", "2-vs-2")))!);
      expect(saves.map(({ scope }) => scope)).toEqual(["player", "player", "player", "team", "team", "outpost", "outpost", "outpost", "game"]);
    });
  });
});
