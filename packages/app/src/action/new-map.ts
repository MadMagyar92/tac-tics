import {
  BaseActionService,
  type DefinitionKey,
  type DefinitionService,
  type MapDefinition,
  type MapObject,
  type MapTerrainDefinition,
  type NewMapActionInput,
  type NewMapActionOutput,
  type NewMapActionPlan,
  type NewMapActionResult,
  type ObjectService,
  type Position,
  Scope,
  type TerrainObject,
} from "@tac-tics/api";
import { fillNewMap, fillNewTerrain, generateMapId, generateTerrainId, sameKey } from "../common";

export const NEW_MAP_ACTION = { scope: "action", name: "new-map" };

/**
 * Creates the map of a map definition, with a square of static terrain for every position of the map that no outpost covers.
 * A square takes the terrain the map definition lists at its position, or else the default terrain of the map definition.
 *
 * There is only one map per map definition: when a map already exists for the definition, that map is given back as it is,
 * with no new terrain. The terrain is saved before the map, so a saved map always has its terrain.
 */
export class NewMapActionService extends BaseActionService<NewMapActionInput, NewMapActionPlan, NewMapActionResult, NewMapActionOutput> {
  constructor(
    private definitionService: DefinitionService,
    private objectService: ObjectService,
  ) {
    super();
  }

  plan(input: NewMapActionInput): NewMapActionPlan | undefined {
    const { definition, target } = input;
    if (target.scope !== Scope.Map) {
      return undefined;
    }

    const mapDefinition = this.definitionService.get<MapDefinition>(target);
    if (!mapDefinition) {
      return undefined;
    }

    const maps = [...this.objectService.loadAll<MapObject>(Scope.Map).values()];
    const map = maps.find(({ definition: key }) => sameKey(key, target));
    if (map) {
      return { definition, map, terrains: [] };
    }

    const id = generateMapId(maps.map(({ identifier }) => identifier.id));
    return { definition, map: fillNewMap(id, target), terrains: this.fillTerrainsFromMap(id, mapDefinition) };
  }

  private fillTerrainsFromMap(mapId: string, { size, defaultTerrain, terrain, outposts }: MapDefinition): TerrainObject[] {
    const covered = outposts.flatMap(({ positions }) => positions);
    const terrains: TerrainObject[] = [];
    for (let y = 0; y < size.y; y++) {
      for (let x = 0; x < size.x; x++) {
        if (covered.some((position) => position.x === x && position.y === y)) {
          continue;
        }
        const key = this.getTerrainAtPosition(terrain, { x, y }) ?? defaultTerrain;
        terrains.push(fillNewTerrain(mapId, generateTerrainId(terrains.map(({ identifier }) => identifier.id)), key, { x, y }));
      }
    }
    return terrains;
  }

  private getTerrainAtPosition(terrain: MapTerrainDefinition[], { x, y }: Position): DefinitionKey | undefined {
    return terrain.find(({ positions }) => positions.some((position) => position.x === x && position.y === y))?.definition;
  }

  preview({ map, terrains }: NewMapActionPlan): NewMapActionResult {
    return { map, terrains };
  }

  commit({ map, terrains }: NewMapActionResult): NewMapActionOutput {
    for (const terrain of terrains) {
      this.objectService.save<TerrainObject>(Scope.Terrain, terrain);
    }
    this.objectService.save<MapObject>(Scope.Map, map);
    return { definition: NEW_MAP_ACTION, map, terrains };
  }
};
