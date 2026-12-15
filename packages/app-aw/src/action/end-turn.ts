import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import type { EndTurnActionInput, EndTurnActionPlan, EndTurnActionResult, EndTurnActionSubResult, LoseTurnsActionPlan } from "@tac-tics/api-aw";
import { StagedObjectServiceImpl } from "@tac-tics/app";
import { END_GAME_ACTION, EndGameActionHandlerImpl } from "./sub/end-game";
import { END_TURN_ACTION, EndTurnActionSubHandlerImpl } from "./sub/end-turn";
import { LOSE_TURNS_ACTION, LoseTurnsActionHandlerImpl } from "./sub/lose-turns";

export { END_TURN_ACTION };

/** The handler of the end of the turn itself, of the loss of turns it can lead to, and of the end of the game that loss leads to, all on the same object service. */
type EndTurnHandlers = {
  endTurn: EndTurnActionSubHandlerImpl;
  loseTurns: LoseTurnsActionHandlerImpl;
  endGame: EndGameActionHandlerImpl;
};

export class EndTurnActionHandlerImpl implements ActionHandler<EndTurnActionInput, EndTurnActionPlan, EndTurnActionResult> {
  private readonly handlers: EndTurnHandlers;

  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {
    this.handlers = this.createHandlers(objectService);
  }

  private createHandlers(objectService: ObjectService): EndTurnHandlers {
    return {
      endTurn: new EndTurnActionSubHandlerImpl(objectService),
      loseTurns: new LoseTurnsActionHandlerImpl(objectService, this.definitionService),
      endGame: new EndGameActionHandlerImpl(objectService),
    };
  }

  getName(): string {
    return END_TURN_ACTION;
  }

  plan(input: EndTurnActionInput): EndTurnActionPlan | undefined {
    const endTurn = this.handlers.endTurn.plan(input);
    if (!endTurn) {
      return undefined;
    }
    const loseTurns = this.stageLoseTurns(this.handlers.endTurn.preview(endTurn));
    const endGame = loseTurns && this.handlers.endGame.plan({ name: END_GAME_ACTION, game: loseTurns.game, win: loseTurns.win });
    return { ...endTurn, loseTurns, endGame };
  }

  private stageLoseTurns(result: EndTurnActionSubResult): LoseTurnsActionPlan | undefined {
    const staged = this.createHandlers(new StagedObjectServiceImpl(this.objectService));
    staged.endTurn.commit(result);
    return staged.loseTurns.plan({ name: LOSE_TURNS_ACTION, game: result.game });
  }

  preview(plan: EndTurnActionPlan): EndTurnActionResult {
    return {
      ...this.handlers.endTurn.preview(plan),
      loseTurns: plan.loseTurns && this.handlers.loseTurns.preview(plan.loseTurns),
      endGame: plan.endGame && this.handlers.endGame.preview(plan.endGame),
    };
  }

  commit(result: EndTurnActionResult): boolean {
    return [
      this.handlers.endTurn.commit(result),
      !result.loseTurns || this.handlers.loseTurns.commit(result.loseTurns),
      !result.endGame || this.handlers.endGame.commit(result.endGame),
    ].every(Boolean);
  }
};
