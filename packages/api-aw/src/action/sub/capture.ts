import type { ActionPlan, ActionResult } from "@tac-tics/api";
import type { CaptureObject } from "../../object/action/capture";
import type { OutpostObject } from "../../object/outpost";
import type { UnitObject } from "../../object/unit";

export type CaptureActionSubPlan = ActionPlan & {
  unit: UnitObject;
  target: OutpostObject;
  capture: CaptureObject;
  amount: number;
};

export type CaptureActionSubResult = ActionResult & {
  unit: UnitObject;
  target: OutpostObject;
  capture: CaptureObject;
};
