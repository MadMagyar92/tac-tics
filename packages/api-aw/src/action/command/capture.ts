import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { CaptureObject } from "../../object/action/capture";
import type { OutpostObject } from "../../object/outpost";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type CaptureActionInput = ActionInput & UnitObjectInput & {
  target: OutpostObject;
};

export type CaptureActionPlan = ActionPlan & {
  unit: UnitObject;
  target: OutpostObject;
  capture: CaptureObject;
  amount: number;
};

export type CaptureActionResult = ActionResult & {
  unit: UnitObject;
  target: OutpostObject;
  capture: CaptureObject;
};
