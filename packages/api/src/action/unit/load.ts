import { TransportObject, UnitObject } from "../../object";
import { ActionOutput, ActionPlan, ActionResult, UnitActionInput } from "../app";

export type LoadActionInput = UnitActionInput & {
    target: UnitObject;
};

export type LoadActionPlan = ActionPlan & {
  unit: UnitObject;
  target: UnitObject;
  transport: TransportObject;
};

export type LoadActionResult = ActionResult & {
  unit: UnitObject;
  target: UnitObject;
  transport: TransportObject;
};

export type LoadActionOutput = ActionOutput & LoadActionResult;
