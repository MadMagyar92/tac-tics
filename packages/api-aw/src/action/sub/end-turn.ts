import type { ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObject } from "../../object/game";
import type { PlayerObject } from "../../object/player";
import type { UnitObject } from "../../object/unit";

export type EndTurnActionSubPlan = ActionPlan & {
  game: GameObject;
  player: PlayerObject;
  units: UnitObject[];
};

export type EndTurnActionSubResult = ActionResult & {
  game: GameObject;
  units: UnitObject[];
};
