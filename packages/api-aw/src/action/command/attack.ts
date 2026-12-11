import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { AttackObject } from "../../object/action/attack";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type AttackActionInput = ActionInput & UnitObjectInput & {
  target: UnitObject;
};

export type AttackActionPlan = ActionPlan & {
  unit: UnitObject;
  target: UnitObject;
  attack: AttackObject;
  damage: number;
  counterAttack: AttackObject | undefined;
  counterDamage: number;
};

export type AttackActionResult = ActionResult & {
  unit: UnitObject;
  target: UnitObject;
  attack: AttackObject;
  counterAttack: AttackObject | undefined;
};
