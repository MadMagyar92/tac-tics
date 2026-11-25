import { OutpostObject, TerrainObject, TransportObject, UnitObject } from "../../object";
import { ActionOutput, ActionPlan, ActionResult, UnitActionInput } from "../app";

export type UnloadActionInput = UnitActionInput & {
  target: UnitObject;
  terrain: TerrainObject | OutpostObject;
};

export type UnloadActionPlan = ActionPlan & {
  unit: UnitObject;
  target: UnitObject;
  terrain: TerrainObject | OutpostObject;
  transport: TransportObject;
};

export type UnloadActionResult = ActionResult & {
  unit: UnitObject;
  target: UnitObject;
  transport: TransportObject;
};

export type UnloadActionOutput = ActionOutput & UnloadActionResult;
