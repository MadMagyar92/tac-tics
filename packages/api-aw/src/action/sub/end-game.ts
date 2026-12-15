import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObject, GameObjectInput } from "../../object/game";
import type { WinObject } from "../../object/win";

export type EndGameActionInput = ActionInput & GameObjectInput & {
  win: WinObject | undefined;
};

export type EndGameActionPlan = ActionPlan & {
  game: GameObject;
  win: WinObject;
};

export type EndGameActionResult = ActionResult & {
  game: GameObject;
  win: WinObject;
};
