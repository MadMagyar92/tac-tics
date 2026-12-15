import type { ActionPlan, ActionResult } from "@tac-tics/api";
import type { AttackObject } from "../../object/action/attack";
import type { UnitObject } from "../../object/unit";

export type AttackActionSubPlan = ActionPlan & {
  unit: UnitObject;
  target: UnitObject;
  attack: AttackObject;
  damage: number;
  counterAttack: AttackObject | undefined;
  counterDamage: number;
};

export type AttackActionSubResult = ActionResult & {
  unit: UnitObject;
  target: UnitObject;
  attack: AttackObject;
  counterAttack: AttackObject | undefined;
};
