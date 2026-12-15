import type { ActionHandler, ActionInput, ActionPlan, ActionResult, DefinitionService, ObjectService } from "@tac-tics/api";
import type { StartTurnActionInput, StartTurnActionPlan, StartTurnActionResult } from "@tac-tics/api-aw";
import { StagedObjectServiceImpl } from "@tac-tics/app";
import { ADD_FUNDS_ACTION, AddFundsActionHandlerImpl } from "../sub/add-funds";
import { END_GAME_ACTION, EndGameActionHandlerImpl } from "../sub/end-game";
import { LOSE_FUEL_ACTION, LoseFuelActionHandlerImpl } from "../sub/lose-fuel";
import { REPAIR_ALL_ACTION, RepairAllActionHandlerImpl } from "../sub/repair-all";
import { SPEND_FUEL_ACTION, SpendFuelActionHandlerImpl } from "../sub/spend-fuel";
import { SUPPLY_ALL_ACTION, SupplyAllActionHandlerImpl } from "../sub/supply-all";

export const START_TURN_ACTION = "start-turn";

/** The handler of each action that starts a turn, and of the end of the game the loss of units to fuel can lead to, all on the same object service. */
type StartTurnHandlers = {
  spendFuel: SpendFuelActionHandlerImpl;
  loseFuel: LoseFuelActionHandlerImpl;
  endGame: EndGameActionHandlerImpl;
  addFunds: AddFundsActionHandlerImpl;
  repairAll: RepairAllActionHandlerImpl;
  supplyAll: SupplyAllActionHandlerImpl;
};

export class StartTurnActionHandlerImpl implements ActionHandler<StartTurnActionInput, StartTurnActionPlan, StartTurnActionResult> {
  private readonly handlers: StartTurnHandlers;

  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {
    this.handlers = this.createHandlers(objectService);
  }

  private createHandlers(objectService: ObjectService): StartTurnHandlers {
    return {
      spendFuel: new SpendFuelActionHandlerImpl(objectService, this.definitionService),
      loseFuel: new LoseFuelActionHandlerImpl(objectService),
      endGame: new EndGameActionHandlerImpl(objectService),
      addFunds: new AddFundsActionHandlerImpl(objectService, this.definitionService),
      repairAll: new RepairAllActionHandlerImpl(objectService, this.definitionService),
      supplyAll: new SupplyAllActionHandlerImpl(objectService, this.definitionService),
    };
  }

  getName(): string {
    return START_TURN_ACTION;
  }

  plan({ game }: StartTurnActionInput): StartTurnActionPlan | undefined {
    const staged = this.createHandlers(new StagedObjectServiceImpl(this.objectService));
    const spendFuel = this.stagePlan(staged.spendFuel, { name: SPEND_FUEL_ACTION, game });
    if (!spendFuel) {
      return undefined;
    }

    const loseFuel = this.stagePlan(staged.loseFuel, { name: LOSE_FUEL_ACTION, game, playerIds: spendFuel.destroyed.map(({ playerId }) => playerId) });
    const endGame = loseFuel && this.stagePlan(staged.endGame, { name: END_GAME_ACTION, game: loseFuel.game, win: loseFuel.win });
    const addFunds = this.stagePlan(staged.addFunds, { name: ADD_FUNDS_ACTION, game });
    const repairAll = this.stagePlan(staged.repairAll, { name: REPAIR_ALL_ACTION, game });
    const supplyAll = this.stagePlan(staged.supplyAll, { name: SUPPLY_ALL_ACTION, game });
    return { name: START_TURN_ACTION, spendFuel, loseFuel, endGame, addFunds, repairAll, supplyAll };
  }

  private stagePlan<I extends ActionInput, P extends ActionPlan, R extends ActionResult>(handler: ActionHandler<I, P, R>, input: I): P | undefined {
    const plan = handler.plan(input);
    if (plan) {
      handler.commit(handler.preview(plan));
    }
    return plan;
  }

  preview({ spendFuel, loseFuel, endGame, addFunds, repairAll, supplyAll }: StartTurnActionPlan): StartTurnActionResult {
    return {
      name: START_TURN_ACTION,
      spendFuel: this.handlers.spendFuel.preview(spendFuel),
      loseFuel: loseFuel && this.handlers.loseFuel.preview(loseFuel),
      endGame: endGame && this.handlers.endGame.preview(endGame),
      addFunds: addFunds && this.handlers.addFunds.preview(addFunds),
      repairAll: repairAll && this.handlers.repairAll.preview(repairAll),
      supplyAll: supplyAll && this.handlers.supplyAll.preview(supplyAll),
    };
  }

  commit({ spendFuel, loseFuel, endGame, addFunds, repairAll, supplyAll }: StartTurnActionResult): boolean {
    return [
      this.handlers.spendFuel.commit(spendFuel),
      !loseFuel || this.handlers.loseFuel.commit(loseFuel),
      !endGame || this.handlers.endGame.commit(endGame),
      !addFunds || this.handlers.addFunds.commit(addFunds),
      !repairAll || this.handlers.repairAll.commit(repairAll),
      !supplyAll || this.handlers.supplyAll.commit(supplyAll),
    ].every(Boolean);
  }
};
