import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type WaitActionInput = ActionInput & UnitObjectInput;

export type WaitActionPlan = ActionPlan & {
  unit: UnitObject;
};

export type WaitActionResult = ActionResult & {
  unit: UnitObject;
};
