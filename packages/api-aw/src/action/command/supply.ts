import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { AttackObject } from "../../object/action/attack";
import type { MoveObject } from "../../object/action/move";
import type { SupplyObject } from "../../object/action/supply";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type SupplyActionInput = ActionInput & UnitObjectInput;

export type SupplyActionPlan = ActionPlan & {
  unit: UnitObject;
  supply: SupplyObject;
  targets: UnitObject[];
  moves: MoveObject[];
  fuels: number[];
  attacks: AttackObject[];
  ammos: number[];
};

export type SupplyActionResult = ActionResult & {
  unit: UnitObject;
  moves: MoveObject[];
  attacks: AttackObject[];
};
