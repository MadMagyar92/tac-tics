import type { ActionHandler, ObjectService } from "@tac-tics/api";
import type { SaveGameActionInput, SaveGameActionPlan, SaveGameActionResult } from "@tac-tics/api-aw";

export const SAVE_GAME_ACTION = "save-game";

export class SaveGameActionHandlerImpl implements ActionHandler<SaveGameActionInput, SaveGameActionPlan, SaveGameActionResult> {
  constructor(private objectService: ObjectService) {}

  getName(): string {
    return SAVE_GAME_ACTION;
  }

  plan({ gameId }: SaveGameActionInput): SaveGameActionPlan {
    return { name: SAVE_GAME_ACTION, gameId };
  }

  preview({ gameId }: SaveGameActionPlan): SaveGameActionResult {
    return { name: SAVE_GAME_ACTION, gameId };
  }

  commit({ gameId }: SaveGameActionResult): boolean {
    this.objectService.saveAllForGame(gameId);
    return true;
  }
};
