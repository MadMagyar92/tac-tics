import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { CaptureObject } from "../../object/action/capture";
import type { MoveObject } from "../../object/action/move";
import type { OutpostObject } from "../../object/outpost";
import type { TerrainObject } from "../../object/terrain";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type MoveActionInput = ActionInput & UnitObjectInput & {
  targets: (TerrainObject | OutpostObject)[];
  canEndOnAlly: boolean;
};

export type MoveActionPlan = ActionPlan & {
  unit: UnitObject;
  targets: (TerrainObject | OutpostObject)[];
  move: MoveObject;
  others: UnitObject[];
  costs: number[];
  capture: CaptureObject | undefined;
};

export type MoveActionResult = ActionResult & {
  unit: UnitObject;
  move: MoveObject;
  interrupted: boolean;
  capture: CaptureObject | undefined;
};
