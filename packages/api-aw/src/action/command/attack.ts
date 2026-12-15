import type { ActionInput } from "@tac-tics/api";
import type { UnitObject, UnitObjectInput } from "../../object/unit";
import type { AttackActionSubPlan, AttackActionSubResult } from "../sub/attack";
import type { EndGameActionPlan, EndGameActionResult } from "../sub/end-game";
import type { LoseUnitsActionPlan, LoseUnitsActionResult } from "../sub/lose-units";

export type AttackActionInput = ActionInput & UnitObjectInput & {
  target: UnitObject;
};

export type AttackActionPlan = AttackActionSubPlan & {
  loseUnits: LoseUnitsActionPlan | undefined;
  endGame: EndGameActionPlan | undefined;
};

export type AttackActionResult = AttackActionSubResult & {
  loseUnits: LoseUnitsActionResult | undefined;
  endGame: EndGameActionResult | undefined;
};
