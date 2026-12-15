import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import type { AttackActionInput, AttackActionPlan, AttackActionResult, AttackActionSubResult, GameObject, LoseUnitsActionPlan } from "@tac-tics/api-aw";
import { StagedObjectServiceImpl } from "@tac-tics/app";
import { ATTACK_ACTION, AttackActionSubHandlerImpl } from "../sub/attack";
import { END_GAME_ACTION, EndGameActionHandlerImpl } from "../sub/end-game";
import { LOSE_UNITS_ACTION, LoseUnitsActionHandlerImpl } from "../sub/lose-units";

export { ATTACK_ACTION };

/** The handler of the attack itself, of the loss of units it can lead to, and of the end of the game that loss can lead to, all on the same object service. */
type AttackHandlers = {
  attack: AttackActionSubHandlerImpl;
  loseUnits: LoseUnitsActionHandlerImpl;
  endGame: EndGameActionHandlerImpl;
};

export class AttackActionHandlerImpl implements ActionHandler<AttackActionInput, AttackActionPlan, AttackActionResult> {
  private readonly handlers: AttackHandlers;

  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {
    this.handlers = this.createHandlers(objectService);
  }

  private createHandlers(objectService: ObjectService): AttackHandlers {
    return {
      attack: new AttackActionSubHandlerImpl(objectService, this.definitionService),
      loseUnits: new LoseUnitsActionHandlerImpl(objectService),
      endGame: new EndGameActionHandlerImpl(objectService),
    };
  }

  getName(): string {
    return ATTACK_ACTION;
  }

  plan(input: AttackActionInput): AttackActionPlan | undefined {
    const attack = this.handlers.attack.plan(input);
    if (!attack) {
      return undefined;
    }
    const loseUnits = this.stageLoseUnits(input.game, this.handlers.attack.preview(attack));
    const endGame = loseUnits && this.handlers.endGame.plan({ name: END_GAME_ACTION, game: loseUnits.game, win: loseUnits.win });
    return { ...attack, loseUnits, endGame };
  }

  private stageLoseUnits(game: GameObject, result: AttackActionSubResult): LoseUnitsActionPlan | undefined {
    const playerIds = [result.unit, result.target].filter(({ health }) => health <= 0).map(({ playerId }) => playerId);
    if (playerIds.length === 0) {
      return undefined;
    }
    const staged = this.createHandlers(new StagedObjectServiceImpl(this.objectService));
    staged.attack.commit(result);
    return staged.loseUnits.plan({ name: LOSE_UNITS_ACTION, game, playerIds });
  }

  preview(plan: AttackActionPlan): AttackActionResult {
    return {
      ...this.handlers.attack.preview(plan),
      loseUnits: plan.loseUnits && this.handlers.loseUnits.preview(plan.loseUnits),
      endGame: plan.endGame && this.handlers.endGame.preview(plan.endGame),
    };
  }

  commit(result: AttackActionResult): boolean {
    return [
      this.handlers.attack.commit(result),
      !result.loseUnits || this.handlers.loseUnits.commit(result.loseUnits),
      !result.endGame || this.handlers.endGame.commit(result.endGame),
    ].every(Boolean);
  }
};
