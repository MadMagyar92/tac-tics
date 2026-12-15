import type { ActionHandler, ObjectService } from "@tac-tics/api";
import type { SaveAllActionInput, SaveAllActionPlan, SaveAllActionResult } from "@tac-tics/api-aw";

export const SAVE_ALL_ACTION = "save-all";

export class SaveAllActionHandlerImpl implements ActionHandler<SaveAllActionInput, SaveAllActionPlan, SaveAllActionResult> {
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
