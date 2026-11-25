import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  GameDefinition,
  GameObject,
  Id,
  MapDefinition,
  MapObject,
  NewGameActionInput,
  ObjectService,
  OffenseDefinition,
  UnitDefinition,
} from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { NEW_GAME_ACTION, NewGameActionService } from "../new-game";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const gameDefinition = (name: string, playersMax: number): GameDefinition => ({ definition: key("game", name), turnsMax: 100, playersMax });

const offenseDefinition = (name: string, ammoMax: number): OffenseDefinition => ({
  definition: key("offense", name),
  ammoMax,
  rangeMin: 1,
  rangeMax: 1,
  damage: [],
});

const kind = (name: string, fuelMax: number, offenses: string[], transport?: string): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost: 1000,
  visionMax: 2,
  fuelMax,
  moveMax: 3,
  movement: key("movement", name === "apc" ? "tread" : "foot"),
  offenses: offenses.map((offense) => key("offense", offense)),
  capture: undefined,
  transport: transport === undefined ? undefined : key("transport", transport),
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
 * headquarters at (0, 0) and the infantry at (1, 0) and (1, 1). Nobody holds the cities at (2, 0) and (2, 1).
 */
const duel = mapDefinition("duel", {
  outposts: [outposts("headquarters", "blue-moon", [4, 0]), outposts("headquarters", "orange-star", [0, 0]), outposts("city", undefined, [2, 0], [2, 1])],
  units: [units("infantry", "orange-star", [1, 0], [1, 1]), units("apc", "blue-moon", [3, 0])],
});

const definitions: Definition[] = [
  gameDefinition("2-player", 2),
  gameDefinition("4-player", 4),
  ...["orange-star", "blue-moon", "green-earth"].map((name) => ({ definition: key("player", name) })),
  offenseDefinition("rifle", 9),
  offenseDefinition("cannon", 9),
  offenseDefinition("machine-gun", 99),
  kind("infantry", 99, ["rifle"]),
  kind("tank", 60, ["cannon", "machine-gun"]),
  kind("apc", 70, [], "apc"),
  kind("artillery", 50, ["cannon", "missing"]), // an offense that is not defined
  duel,
  mapDefinition("trio", { outposts: [outposts("headquarters", "orange-star", [0, 0]), outposts("headquarters", "blue-moon", [4, 0]), outposts("headquarters", "green-earth", [2, 1])], units: [] }),
  mapDefinition("tanks", { outposts: [], units: [units("tank", "orange-star", [0, 0], [1, 0])] }),
  mapDefinition("neutral", { outposts: [outposts("city", undefined, [0, 0])], units: [] }),
  mapDefinition("stranger", { outposts: [outposts("headquarters", "orange-star", [0, 0]), outposts("headquarters", "black-hole", [4, 0])], units: [] }),
  mapDefinition("unknown-unit", { outposts: [outposts("headquarters", "orange-star", [0, 0])], units: [units("nope", "orange-star", [1, 0])] }),
  mapDefinition("unknown-offense", { outposts: [outposts("headquarters", "orange-star", [0, 0])], units: [units("artillery", "orange-star", [1, 0])] }),
];

const mapOf = (id: string, name: string): MapObject => ({ identifier: { id }, definition: key("map", name) });

const maps = [
  mapOf("map-1", "duel"),
  mapOf("map-2", "trio"),
  mapOf("map-3", "tanks"),
  mapOf("map-4", "neutral"),
  mapOf("map-5", "stranger"),
  mapOf("map-6", "unknown-unit"),
  mapOf("map-7", "unknown-offense"),
  mapOf("map-8", "gone"), // a map whose definition is not defined
];

const gameOf = (id: string): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 3, playerTurn: 1, mapId: "map-1" });

/**
 * A definition service that knows `definitions`, and an object service that holds `maps` and `games` and remembers every
 * save, in order.
 */
function createWorld(games: GameObject[] = [gameOf("game-1")]) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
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
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "map") {
        unexpected(`load in the scope "${scope}"`);
      }
      return maps.find((map) => map.identifier.id === identifier.id) as unknown as O | undefined;
    },
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push({ scope, object });
      return object.identifier;
    },
  };

  return { service: new NewGameActionService(definitionService, objectService), saves };
}

const actionInput = (mapId = "map-1", target = key("game", "2-player")): NewGameActionInput => ({ definition: NEW_GAME_ACTION, target, mapId });

const planOf = (mapId = "map-1", target = key("game", "2-player")) => createWorld().service.plan(actionInput(mapId, target));

describe("NEW_GAME_ACTION", () => {
  it("is the action named new-game", () => {
    expect(NEW_GAME_ACTION).toEqual({ scope: "action", name: "new-game" });
  });
});

describe("NewGameActionService", () => {
  describe("plan", () => {
    describe("the game", () => {
      it("is of the game definition, on the map, at the first turn of the first player, with the next id", () => {
        expect(planOf()).toMatchObject({
          definition: NEW_GAME_ACTION,
          game: { identifier: { id: "game-2" }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "map-1" },
        });
      });

      it("has the first id when there are no games", () => {
        expect(createWorld([]).service.plan(actionInput())?.game.identifier).toEqual({ id: "game-1" });
      });
    });

    describe("the players", () => {
      it("are the players of the outposts and units of the map, in the order they first hold one, with no funds", () => {
        expect(planOf()?.players).toEqual([
          { identifier: { id: "player-1", gameId: "game-2" }, definition: key("player", "blue-moon"), order: 0, funds: 0 },
          { identifier: { id: "player-2", gameId: "game-2" }, definition: key("player", "orange-star"), order: 1, funds: 0 },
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

    describe("the outposts", () => {
      it("are every outpost of the map, in order, held by the player of the game who holds it on the map, at full health", () => {
        expect(planOf()?.outposts).toEqual([
          { identifier: { id: "outpost-1", gameId: "game-2" }, definition: key("outpost", "headquarters"), position: { x: 4, y: 0 }, health: 20, playerId: "player-1" },
          { identifier: { id: "outpost-2", gameId: "game-2" }, definition: key("outpost", "headquarters"), position: { x: 0, y: 0 }, health: 20, playerId: "player-2" },
          { identifier: { id: "outpost-3", gameId: "game-2" }, definition: key("outpost", "city"), position: { x: 2, y: 0 }, health: 20, playerId: undefined },
          { identifier: { id: "outpost-4", gameId: "game-2" }, definition: key("outpost", "city"), position: { x: 2, y: 1 }, health: 20, playerId: undefined },
        ]);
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
            movementId: "movement-1",
            offenseIds: ["offense-1"],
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
            movementId: "movement-1",
            offenseIds: ["offense-1"],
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
            movementId: "movement-1",
            offenseIds: [],
            transportId: "transport-1",
          },
        ]);
      });

      it("each have a movement of their kind, with its fuel full", () => {
        expect(planOf()?.movements).toEqual([
          { identifier: { id: "movement-1", gameId: "game-2", unitId: "unit-1" }, definition: key("movement", "foot"), fuel: 99 },
          { identifier: { id: "movement-1", gameId: "game-2", unitId: "unit-2" }, definition: key("movement", "foot"), fuel: 99 },
          { identifier: { id: "movement-1", gameId: "game-2", unitId: "unit-3" }, definition: key("movement", "tread"), fuel: 70 },
        ]);
      });

      it("each have the offenses of their kind, in order, with their ammo full", () => {
        expect(planOf("map-3")?.offenses).toEqual([
          { identifier: { id: "offense-1", gameId: "game-2", unitId: "unit-1" }, definition: key("offense", "cannon"), ammo: 9 },
          { identifier: { id: "offense-2", gameId: "game-2", unitId: "unit-1" }, definition: key("offense", "machine-gun"), ammo: 99 },
          { identifier: { id: "offense-1", gameId: "game-2", unitId: "unit-2" }, definition: key("offense", "cannon"), ammo: 9 },
          { identifier: { id: "offense-2", gameId: "game-2", unitId: "unit-2" }, definition: key("offense", "machine-gun"), ammo: 99 },
        ]);
      });

      it("have a transport, holding no units, only when their kind transports", () => {
        expect(planOf()?.transports).toEqual([{ identifier: { id: "transport-1", gameId: "game-2", unitId: "unit-3" }, definition: key("transport", "apc"), unitIds: [] }]);
        expect(planOf("map-3")?.transports).toEqual([]);
      });

      it("are refused when one is not defined", () => {
        expect(planOf("map-6")).toBeUndefined();
      });

      it("are refused when one of the offenses of one is not defined", () => {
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

      it("is refused on a map that does not exist", () => {
        expect(planOf("map-9")).toBeUndefined();
      });

      it("is refused on a map whose definition is not defined", () => {
        expect(planOf("map-8")).toBeUndefined();
      });
    });

    it("saves nothing", () => {
      const { service, saves } = createWorld();
      service.plan(actionInput());
      expect(saves).toEqual([]);
    });
  });

  describe("preview", () => {
    it("gives everything in the game, and saves nothing", () => {
      const { service, saves } = createWorld();
      const { definition: _definition, ...result } = service.plan(actionInput())!;
      expect(service.preview(service.plan(actionInput())!)).toEqual(result);
      expect(saves).toEqual([]);
    });
  });

  describe("execute", () => {
    it("gives what committing the preview gives", () => {
      const { service } = createWorld();
      const plan = service.plan(actionInput())!;
      expect(createWorld().service.execute(plan)).toEqual(service.commit(service.preview(plan)));
    });

    it("gives the output of the new game: its result, with the definition of the new game", () => {
      const { service } = createWorld();
      const plan = service.plan(actionInput())!;
      expect(service.execute(plan)).toEqual({ ...service.preview(plan), definition: NEW_GAME_ACTION });
    });

    it("saves the players, the outposts, the units with their movements, offenses and transports, then the game last", () => {
      const { service, saves } = createWorld();
      service.execute(service.plan(actionInput())!);
      expect(saves.map(({ scope }) => scope)).toEqual(["player", "player", "outpost", "outpost", "outpost", "outpost", "unit", "unit", "unit", "movement", "movement", "movement", "offense", "offense", "transport", "game"]);
      expect(saves.at(-1)?.object).toMatchObject({ identifier: { id: "game-2" } });
    });
  });
});
