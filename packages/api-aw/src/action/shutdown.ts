import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { SaveAllActionPlan, SaveAllActionResult } from "./sub/save-all";

export type ShutdownActionInput = ActionInput;

export type ShutdownActionPlan = ActionPlan & {
  saveAll: SaveAllActionPlan;
};

export type ShutdownActionResult = ActionResult & {
  saveAll: SaveAllActionResult;
};
