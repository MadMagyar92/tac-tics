import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { AttackObject } from "../../object/action/attack";
import type { MoveObject } from "../../object/action/move";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type JoinActionInput = ActionInput & UnitObjectInput & {
  move: MoveObject;
  target: UnitObject;
};

export type JoinActionPlan = ActionPlan & {
  unit: UnitObject;
  target: UnitObject;
  move: MoveObject;
  attacks: AttackObject[];
  health: number;
  fuel: number;
  ammos: number[];
};

export type JoinActionResult = ActionResult & {
  unit: UnitObject;
  target: UnitObject;
  move: MoveObject;
  attacks: AttackObject[];
};
