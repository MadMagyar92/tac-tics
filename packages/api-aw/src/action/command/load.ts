import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { TransportObject } from "../../object/action/transport";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type LoadActionInput = ActionInput & UnitObjectInput & {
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
