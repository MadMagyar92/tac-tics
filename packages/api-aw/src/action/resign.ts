import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObject, GameObjectInput } from "../object/game";
import type { OutpostObject } from "../object/outpost";
import type { PlayerObject } from "../object/player";
import type { UnitObject } from "../object/unit";

export type ResignActionInput = ActionInput & GameObjectInput;

export type ResignActionPlan = ActionPlan & {
  game: GameObject;
  player: PlayerObject;
  units: UnitObject[];
  outposts: OutpostObject[];
};

export type ResignActionResult = ActionResult & {
  game: GameObject;
  player: PlayerObject;
  units: UnitObject[];
  outposts: OutpostObject[];
};
