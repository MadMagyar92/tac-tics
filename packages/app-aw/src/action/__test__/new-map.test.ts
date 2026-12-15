import type { BaseObject, Definition, DefinitionKey, DefinitionService, Id, ObjectService } from "@tac-tics/api";
import type { MapDefinition, MapObject, NewMapActionInput, TerrainObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { NEW_MAP_ACTION, NewMapActionHandlerImpl } from "../new-map";
import { executePlan } from "./execute";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

/**
 * A map of 3 by 2: plains at (0, 0) and (1, 0), woods at (2, 1), and the sea everywhere else, but for a headquarters at
 * (0, 1) and a city at (1, 1).
 */
const tiny: MapDefinition = {
  definition: key("map", "tiny"),
  size: { x: 3, y: 2 },
  defaultTerrain: key("terrain", "sea"),
  terrain: [
    { definition: key("terrain", "plain"), positions: [{ x: 1, y: 0 }, { x: 0, y: 0 }] },
    { definition: key("terrain", "woods"), positions: [{ x: 2, y: 1 }] },
  ],
  outposts: [
    { definition: key("outpost", "headquarters"), positions: [{ x: 0, y: 1 }], player: key("player", "orange-star") },
    { definition: key("outpost", "city"), positions: [{ x: 1, y: 1 }], player: undefined },
  ],
  units: [],
};

/** A map of 2 by 1 that outposts cover whole. */
const crowded: MapDefinition = {
  definition: key("map", "crowded"),
  size: { x: 2, y: 1 },
  defaultTerrain: key("terrain", "sea"),
  terrain: [],
  outposts: [{ definition: key("outpost", "city"), positions: [{ x: 0, y: 0 }, { x: 1, y: 0 }], player: undefined }],
  units: [],
};

const definitions: Definition[] = [tiny, crowded, { definition: key("game", "tiny") }];

const mapOf = (id: string, name: string): MapObject => ({ identifier: { id }, definition: key("map", name) });

/**
 * A definition service that knows `definitions`, and an object service that holds `maps` and remembers every save, in order.
 */
function createWorld(maps: MapObject[] = [mapOf("map-1", "spann-island")]) {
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
      if (scope !== "map") {
        unexpected(`loadAll in the scope "${scope}"`);
      }
      return new Map(maps.map((map) => [map.identifier, map])) as unknown as Map<O["identifier"], O>;
    },
    loadAllFromGame: () => unexpected("loadAllFromGame"),
    load: () => unexpected("load"),
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push({ scope, object });
      return object.identifier;
    },
  };

  return { handler: new NewMapActionHandlerImpl(objectService, definitionService), saves };
}

const actionInput = (target = key("map", "tiny")): NewMapActionInput => ({ name: NEW_MAP_ACTION, target });

const terrainOf = (id: string, name: string, x: number, y: number, mapId = "map-2"): TerrainObject => ({
  identifier: { id, mapId },
  definition: key("terrain", name),
  position: { x, y },
});

describe("NEW_MAP_ACTION", () => {
  it("is the action named new-map", () => {
    expect(NEW_MAP_ACTION).toBe("new-map");
  });
});

describe("NewMapActionHandlerImpl", () => {
  describe("plan", () => {
    it("gives a new map of the map definition, with the next id", () => {
      expect(createWorld().handler.plan(actionInput())).toMatchObject({ map: mapOf("map-2", "tiny") });
    });

    it("gives the first id when there are no maps", () => {
      expect(createWorld([]).handler.plan(actionInput())?.map).toEqual(mapOf("map-1", "tiny"));
    });

    it("gives a terrain for every square no outpost covers, row by row, with the terrain the map definition lists there or else its default", () => {
      expect(createWorld().handler.plan(actionInput())?.terrain).toEqual([
        terrainOf("terrain-1", "plain", 0, 0),
        terrainOf("terrain-2", "plain", 1, 0),
        terrainOf("terrain-3", "sea", 2, 0),
        terrainOf("terrain-4", "woods", 2, 1),
      ]);
    });

    it("gives no terrain for a map that outposts cover whole", () => {
      expect(createWorld().handler.plan(actionInput(key("map", "crowded")))?.terrain).toEqual([]);
    });

    describe("a map that already exists", () => {
      it("is given back as it is, with no terrain", () => {
        const existing = mapOf("map-7", "tiny");
        expect(createWorld([mapOf("map-1", "spann-island"), existing]).handler.plan(actionInput())).toEqual({ name: NEW_MAP_ACTION, map: existing, terrain: [] });
      });

      it("is only one of the same definition: a map of the same name in another scope does not count", () => {
        expect(createWorld([{ identifier: { id: "map-7" }, definition: key("game", "tiny") }]).handler.plan(actionInput())?.map).toEqual(mapOf("map-8", "tiny"));
      });
    });

    describe("what is created", () => {
      it("is refused for a map that is not defined", () => {
        expect(createWorld().handler.plan(actionInput(key("map", "nope")))).toBeUndefined();
      });

      it("is refused for the definition of something that is not a map", () => {
        expect(createWorld().handler.plan(actionInput(key("game", "tiny")))).toBeUndefined();
      });
    });

    it("changes nothing and saves nothing", () => {
      const maps = [mapOf("map-1", "spann-island")];
      const before = JSON.stringify(maps);
      const { handler, saves } = createWorld(maps);
      handler.plan(actionInput());
      expect(JSON.stringify(maps)).toBe(before);
      expect(saves).toEqual([]);
    });
  });

  describe("preview", () => {
    it("gives the map and its terrain, and saves nothing", () => {
      const { handler, saves } = createWorld();
      const plan = handler.plan(actionInput())!;
      expect(handler.preview(plan)).toEqual({ name: NEW_MAP_ACTION, map: plan.map, terrain: plan.terrain });
      expect(saves).toEqual([]);
    });
  });

  describe("execute", () => {
    it("gives the result of the preview, once committed", () => {
      const { handler } = createWorld();
      const plan = handler.plan(actionInput())!;
      expect(executePlan(createWorld().handler, plan)).toEqual(handler.preview(plan));
    });

    it("gives the result of the new map, with its name", () => {
      const { handler } = createWorld();
      const plan = handler.plan(actionInput())!;
      expect(executePlan(handler, plan)).toEqual({ name: NEW_MAP_ACTION, map: plan.map, terrain: plan.terrain });
    });

    it("saves every terrain, then the map last", () => {
      const { handler, saves } = createWorld();
      executePlan(handler, handler.plan(actionInput())!);
      expect(saves.map(({ scope }) => scope)).toEqual(["terrain", "terrain", "terrain", "terrain", "map"]);
      expect(saves.at(-1)?.object).toEqual(mapOf("map-2", "tiny"));
    });

    it("saves only the map, as it was, when it already exists", () => {
      const existing = mapOf("map-7", "tiny");
      const { handler, saves } = createWorld([existing]);
      executePlan(handler, handler.plan(actionInput())!);
      expect(saves).toEqual([{ scope: "map", object: existing }]);
    });
  });
});
