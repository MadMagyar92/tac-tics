import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObjectInput } from "../object/game";
import type { OutpostObject } from "../object/outpost";
import type { PlayerObject } from "../object/player";
import type { UnitObject } from "../object/unit";
import type { EndTurnActionPlan, EndTurnActionResult } from "./end-turn";

export type ResignActionInput = ActionInput & GameObjectInput;

export type ResignActionPlan = ActionPlan & {
  player: PlayerObject;
  units: UnitObject[];
  outposts: OutpostObject[];
  endTurn: EndTurnActionPlan;
};

export type ResignActionResult = ActionResult & {
  player: PlayerObject;
  units: UnitObject[];
  outposts: OutpostObject[];
  endTurn: EndTurnActionResult;
};
