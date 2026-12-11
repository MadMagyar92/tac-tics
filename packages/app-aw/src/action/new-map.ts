import type { ActionHandler, DefinitionService, ObjectService, Position } from "@tac-tics/api";
import {
  AppScope,
  type MapDefinition,
  type MapObject,
  type MapTerrainDefinition,
  type NewMapActionInput,
  type NewMapActionPlan,
  type NewMapActionResult,
  type TerrainObject,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";
import { fillNewMap, fillNewTerrain, generateMapId, generateTerrainId } from "../common/fillers";

export const NEW_MAP_ACTION = "new-map";

/**
 * Creates the map of a map definition, with a square of static terrain for every position of the map that no outpost covers.
 * A square takes the terrain the map definition lists at its position, or else the default terrain of the map definition.
 *
 * There is only one map per map definition: when a map already exists for the definition, that map is given back as it is,
 * with no new terrain. The terrain is saved before the map, so a saved map always has its terrain.
 */
export class NewMapActionHandler implements ActionHandler<NewMapActionInput, NewMapActionPlan, NewMapActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return NEW_MAP_ACTION;
  }

  plan(input: NewMapActionInput): NewMapActionPlan | undefined {
    const { target } = input;
    if (target.scope !== AppScope.Map) {
      return undefined;
    }

    const mapDefinition = this.definitionService.get<MapDefinition>(target);
    if (!mapDefinition) {
      return undefined;
    }

    const maps = [...this.objectService.loadAll<MapObject>(AppScope.Map).values()];
    const map = maps.find(({ definition: key }) => sameKey(key, target));
    if (map) {
      return { name: NEW_MAP_ACTION, map, terrain: [] };
    }

    const id = generateMapId(maps.map(({ identifier }) => identifier.id));
    return { name: NEW_MAP_ACTION, map: fillNewMap(id, target), terrain: this.fillTerrainFromMap(id, mapDefinition) };
  }

  private fillTerrainFromMap(mapId: string, { size, defaultTerrain, terrain: listed, outposts }: MapDefinition): TerrainObject[] {
    const covered = outposts.flatMap(({ positions }) => positions);
    const terrain: TerrainObject[] = [];
    for (let y = 0; y < size.y; y++) {
      for (let x = 0; x < size.x; x++) {
        if (covered.some((position) => samePosition(position, { x, y }))) {
          continue;
        }
        const key = this.getTerrainAtPosition(listed, { x, y })?.definition ?? defaultTerrain;
        terrain.push(fillNewTerrain(mapId, generateTerrainId(terrain.map(({ identifier }) => identifier.id)), key, { x, y }));
      }
    }
    return terrain;
  }

  private getTerrainAtPosition(terrain: MapTerrainDefinition[], position: Position): MapTerrainDefinition | undefined {
    return terrain.find(({ positions }) => positions.some((listed) => samePosition(listed, position)));
  }

  preview({ map, terrain }: NewMapActionPlan): NewMapActionResult {
    return { name: NEW_MAP_ACTION, map, terrain };
  }

  commit({ map, terrain }: NewMapActionResult): boolean {
    for (const square of terrain) {
      this.objectService.save<TerrainObject>(AppScope.Terrain, square);
    }
    this.objectService.save<MapObject>(AppScope.Map, map);
    return true;
  }
};
