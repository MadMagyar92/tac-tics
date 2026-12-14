import type { ActionHandler, ObjectService } from "@tac-tics/api";
import type { SaveAllActionInput, SaveAllActionPlan, SaveAllActionResult } from "@tac-tics/api-aw";

export const SAVE_ALL_ACTION = "save-all";

/**
 * Writes every object held in memory to the object file of its scope, after the end of a turn and every action that follows it, and before the server shuts
 * down. Each file is written in full before the next action is carried out, so whatever a response gives is in storage by the time it is sent.
 *
 * It can always be carried out, even on a game that is over. Its plan and preview hold no objects, so the commit writes the objects as they are held then.
 */
export class SaveAllActionHandler implements ActionHandler<SaveAllActionInput, SaveAllActionPlan, SaveAllActionResult> {
  constructor(private objectService: ObjectService) {}

  getName(): string {
    return SAVE_ALL_ACTION;
  }

  plan(): SaveAllActionPlan {
    return { name: SAVE_ALL_ACTION };
  }

  preview(): SaveAllActionResult {
    return { name: SAVE_ALL_ACTION };
  }

  commit(): boolean {
    this.objectService.saveAll();
    return true;
  }
};
