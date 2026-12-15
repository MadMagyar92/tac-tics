import type { ActionHandler, ObjectService } from "@tac-tics/api";
import { AppScope, type EndGameActionInput, type EndGameActionPlan, type EndGameActionResult, type GameObject, type WinObject } from "@tac-tics/api-aw";

export const END_GAME_ACTION = "end-game";

export class EndGameActionHandlerImpl implements ActionHandler<EndGameActionInput, EndGameActionPlan, EndGameActionResult> {
  constructor(private objectService: ObjectService) {}

  getName(): string {
    return END_GAME_ACTION;
  }

  plan({ game, win }: EndGameActionInput): EndGameActionPlan | undefined {
    if (!win || win.identifier.gameId !== game.identifier.id) {
      return undefined;
    }
    return { name: END_GAME_ACTION, game, win };
  }

  preview({ game, win }: EndGameActionPlan): EndGameActionResult {
    return { name: END_GAME_ACTION, game: { ...game, winId: win.identifier.id }, win };
  }

  commit({ game, win }: EndGameActionResult): boolean {
    this.objectService.save<WinObject>(AppScope.Win, win);
    this.objectService.save<GameObject>(AppScope.Game, game);
    return true;
  }
};
