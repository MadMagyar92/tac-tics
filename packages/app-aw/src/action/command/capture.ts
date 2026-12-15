import type { ActionHandler, DefinitionKey, DefinitionService, ObjectService } from "@tac-tics/api";
import type { CaptureActionInput, CaptureActionPlan, CaptureActionResult, CaptureActionSubResult, GameObject, LoseHeadquartersActionPlan, OutpostDefinition } from "@tac-tics/api-aw";
import { StagedObjectServiceImpl } from "@tac-tics/app";
import { CAPTURE_ACTION, CaptureActionSubHandlerImpl } from "../sub/capture";
import { END_GAME_ACTION, EndGameActionHandlerImpl } from "../sub/end-game";
import { LOSE_HEADQUARTERS_ACTION, LoseHeadquartersActionHandlerImpl } from "../sub/lose-headquarters";

export { CAPTURE_ACTION };

/** The handler of the capture itself, of the loss of headquarters it can lead to, and of the end of the game that loss can lead to, all on the same object service. */
type CaptureHandlers = {
  capture: CaptureActionSubHandlerImpl;
  loseHeadquarters: LoseHeadquartersActionHandlerImpl;
  endGame: EndGameActionHandlerImpl;
};

export class CaptureActionHandlerImpl implements ActionHandler<CaptureActionInput, CaptureActionPlan, CaptureActionResult> {
  private readonly handlers: CaptureHandlers;

  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {
    this.handlers = this.createHandlers(objectService);
  }

  private createHandlers(objectService: ObjectService): CaptureHandlers {
    return {
      capture: new CaptureActionSubHandlerImpl(objectService, this.definitionService),
      loseHeadquarters: new LoseHeadquartersActionHandlerImpl(objectService, this.definitionService),
      endGame: new EndGameActionHandlerImpl(objectService),
    };
  }

  getName(): string {
    return CAPTURE_ACTION;
  }

  plan(input: CaptureActionInput): CaptureActionPlan | undefined {
    const capture = this.handlers.capture.plan(input);
    if (!capture) {
      return undefined;
    }
    const loseHeadquarters = this.stageLoseHeadquarters(input.game, this.handlers.capture.preview(capture));
    const endGame = loseHeadquarters && this.handlers.endGame.plan({ name: END_GAME_ACTION, game: loseHeadquarters.game, win: loseHeadquarters.win });
    return { ...capture, loseHeadquarters, endGame };
  }

  private stageLoseHeadquarters(game: GameObject, result: CaptureActionSubResult): LoseHeadquartersActionPlan | undefined {
    if (result.capture.health > 0 || !this.isHeadquarters(result.target.definition)) {
      return undefined;
    }
    const staged = this.createHandlers(new StagedObjectServiceImpl(this.objectService));
    staged.capture.commit(result);
    return staged.loseHeadquarters.plan({ name: LOSE_HEADQUARTERS_ACTION, game, playerId: result.unit.playerId });
  }

  private isHeadquarters(definition: DefinitionKey): boolean {
    return this.definitionService.get<OutpostDefinition>(definition)?.headquarters ?? false;
  }

  preview(plan: CaptureActionPlan): CaptureActionResult {
    return {
      ...this.handlers.capture.preview(plan),
      loseHeadquarters: plan.loseHeadquarters && this.handlers.loseHeadquarters.preview(plan.loseHeadquarters),
      endGame: plan.endGame && this.handlers.endGame.preview(plan.endGame),
    };
  }

  commit(result: CaptureActionResult): boolean {
    return [
      this.handlers.capture.commit(result),
      !result.loseHeadquarters || this.handlers.loseHeadquarters.commit(result.loseHeadquarters),
      !result.endGame || this.handlers.endGame.commit(result.endGame),
    ].every(Boolean);
  }
};
