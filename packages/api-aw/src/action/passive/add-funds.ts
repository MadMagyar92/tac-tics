import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObjectInput } from "../../object/game";
import type { PlayerObject } from "../../object/player";

export type AddFundsActionInput = ActionInput & GameObjectInput;

export type AddFundsActionPlan = ActionPlan & {
  player: PlayerObject;
  funds: number;
  fundsMax: number;
};

export type AddFundsActionResult = ActionResult & {
  player: PlayerObject;
};
