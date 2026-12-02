import type { UiBaseObject } from "@tac-tics/api";
import type { MapReferenceId } from "./map";

export type TerrainReferenceId = MapReferenceId & {
  terrainId: string;
};

export type TerrainObject = UiBaseObject<MapReferenceId>;
