import { DefinitionKey } from "../definition";
import { MapObject, TerrainObject } from "../object";
import { ActionInput, ActionOutput, ActionPlan, ActionResult } from "./app";

export type NewMapActionInput = ActionInput & {
  target: DefinitionKey;
};

export type NewMapActionPlan = ActionPlan & {
  map: MapObject;
  terrains: TerrainObject[];
};

export type NewMapActionResult = ActionResult & {
  map: MapObject;
  terrains: TerrainObject[];
};

export type NewMapActionOutput = ActionOutput & NewMapActionResult;
