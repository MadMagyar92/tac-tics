import type { ActionInput } from "@tac-tics/api";
import type { GameObjectInput } from "../object/game";
import type { EndGameActionPlan, EndGameActionResult } from "./sub/end-game";
import type { EndTurnActionSubPlan, EndTurnActionSubResult } from "./sub/end-turn";
import type { LoseTurnsActionPlan, LoseTurnsActionResult } from "./sub/lose-turns";

export type EndTurnActionInput = ActionInput & GameObjectInput;

export type EndTurnActionPlan = EndTurnActionSubPlan & {
  loseTurns: LoseTurnsActionPlan | undefined;
  endGame: EndGameActionPlan | undefined;
};

export type EndTurnActionResult = EndTurnActionSubResult & {
  loseTurns: LoseTurnsActionResult | undefined;
  endGame: EndGameActionResult | undefined;
};
