import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { StealthObject } from "../../object/action/stealth";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type StealthActionInput = ActionInput & UnitObjectInput;

export type StealthActionPlan = ActionPlan & {
  unit: UnitObject;
  stealth: StealthObject;
};

export type StealthActionResult = ActionResult & {
  unit: UnitObject;
  stealth: StealthObject;
};
