import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObject, GameObjectInput } from "../../object/game";
import type { OutpostObject } from "../../object/outpost";
import type { PlayerObject } from "../../object/player";

export type LoseUnitsActionInput = ActionInput & GameObjectInput & {
  playerIds: string[];
};

export type LoseUnitsActionPlan = ActionPlan & {
  game: GameObject;
  players: PlayerObject[];
  outposts: OutpostObject[];
};

export type LoseUnitsActionResult = ActionResult & {
  game: GameObject;
  players: PlayerObject[];
  outposts: OutpostObject[];
};
