import type { ActionInput, ActionPlan, ActionResult, DefinitionKey } from "@tac-tics/api";
import type { MapObject } from "../object/map";
import type { TerrainObject } from "../object/terrain";

export type NewMapActionInput = ActionInput & {
  target: DefinitionKey;
};

export type NewMapActionPlan = ActionPlan & {
  map: MapObject;
  terrain: TerrainObject[];
};

export type NewMapActionResult = ActionResult & {
  map: MapObject;
  terrain: TerrainObject[];
};
