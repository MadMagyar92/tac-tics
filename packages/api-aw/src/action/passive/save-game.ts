import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";

export type SaveGameActionInput = ActionInput & {
  gameId: string;
};

export type SaveGameActionPlan = ActionPlan & {
  gameId: string;
};

export type SaveGameActionResult = ActionResult & {
  gameId: string;
};
