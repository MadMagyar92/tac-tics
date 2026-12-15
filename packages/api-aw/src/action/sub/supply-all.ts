import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { AttackObject } from "../../object/action/attack";
import type { MoveObject } from "../../object/action/move";
import type { GameObjectInput } from "../../object/game";
import type { SupplyActionPlan } from "../command/supply";

export type SupplyAllActionInput = ActionInput & GameObjectInput;

export type SupplyAllActionPlan = ActionPlan & {
  supplies: SupplyActionPlan[];
};

export type SupplyAllActionResult = ActionResult & {
  moves: MoveObject[];
  attacks: AttackObject[];
};
