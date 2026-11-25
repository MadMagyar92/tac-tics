import { MovementObject, OutpostObject, TerrainObject, TransportObject, UnitObject } from "../../object";
import { ActionPlan, ActionResult, UnitActionInput } from "../app";
import { MoveActionOutput } from "./move";

export type MultiMoveActionInput = UnitActionInput & {
  targets: (TerrainObject | OutpostObject)[];
};

export type MultiMoveActionPlan = ActionPlan & {
  unit: UnitObject;
  targets: (TerrainObject | OutpostObject)[];
  movement: MovementObject;
  others: UnitObject[];
  costs: number[];
  transport: TransportObject | undefined;
};

export type MultiMoveActionResult = ActionResult & {
  unit: UnitObject;
  movement: MovementObject;
  interrupted: boolean;
  transport: TransportObject | undefined;
};

export type MultiMoveActionOutput = MoveActionOutput & MultiMoveActionResult;
