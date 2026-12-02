import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObject, GameObjectInput } from "../object/game";
import type { PlayerObject } from "../object/player";
import type { UnitObject } from "../object/unit";

export type EndTurnActionInput = ActionInput & GameObjectInput;

export type EndTurnActionPlan = ActionPlan & {
  game: GameObject;
  player: PlayerObject;
  units: UnitObject[];
};

export type EndTurnActionResult = ActionResult & {
  game: GameObject;
  units: UnitObject[];
};
