import type { ActionInput } from "@tac-tics/api";
import type { OutpostObject } from "../../object/outpost";
import type { UnitObjectInput } from "../../object/unit";
import type { CaptureActionSubPlan, CaptureActionSubResult } from "../sub/capture";
import type { EndGameActionPlan, EndGameActionResult } from "../sub/end-game";
import type { LoseHeadquartersActionPlan, LoseHeadquartersActionResult } from "../sub/lose-headquarters";

export type CaptureActionInput = ActionInput & UnitObjectInput & {
  target: OutpostObject;
};

export type CaptureActionPlan = CaptureActionSubPlan & {
  loseHeadquarters: LoseHeadquartersActionPlan | undefined;
  endGame: EndGameActionPlan | undefined;
};

export type CaptureActionResult = CaptureActionSubResult & {
  loseHeadquarters: LoseHeadquartersActionResult | undefined;
  endGame: EndGameActionResult | undefined;
};
