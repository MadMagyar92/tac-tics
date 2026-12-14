import type { ActionInput, ActionPlan, DefinitionService, ObjectService } from "@tac-tics/api";
import type { GameObjectInput } from "@tac-tics/api-aw";
import { ActionServiceImpl } from "@tac-tics/app";
import { AttackActionHandler } from "./command/attack";
import { CaptureActionHandler } from "./command/capture";
import { JoinActionHandler } from "./command/join";
import { LoadActionHandler } from "./command/load";
import { MoveActionHandler } from "./command/move";
import { StealthActionHandler } from "./command/stealth";
import { SupplyActionHandler } from "./command/supply";
import { TransportActionHandler } from "./command/transport";
import { WaitActionHandler } from "./command/wait";
import { DeployActionHandler } from "./deploy";
import { EndTurnActionHandler } from "./end-turn";
import { NewGameActionHandler } from "./new-game";
import { NewMapActionHandler } from "./new-map";
import { AddFundsActionHandler } from "./passive/add-funds";
import { EndGameActionHandler } from "./passive/end-game";
import { LoseFuelActionHandler } from "./passive/lose-fuel";
import { LoseHeadquartersActionHandler } from "./passive/lose-headquarters";
import { LoseUnitsActionHandler } from "./passive/lose-units";
import { RepairAllActionHandler } from "./passive/repair-all";
import { SaveAllActionHandler } from "./passive/save-all";
import { SpendFuelActionHandler } from "./passive/spend-fuel";
import { SupplyAllActionHandler } from "./passive/supply-all";
import { ResignActionHandler } from "./resign";
import { ShutdownActionHandler } from "./shutdown";

/**
 * Carries out the actions of the game, with handlers that are each made once, on the object and definition services it
 * is given.
 *
 * The move that each action of a unit can be carried out after has a handler here, though no route of its own, since the route of the action
 * plans it first. Every action on a game that is over, one with a win, is refused, passive actions included.
 */
export class AWActionServiceImpl extends ActionServiceImpl {
  constructor(objectService: ObjectService, definitionService: DefinitionService) {
    super(objectService, definitionService, [
      AddFundsActionHandler,
      AttackActionHandler,
      CaptureActionHandler,
      DeployActionHandler,
      EndGameActionHandler,
      EndTurnActionHandler,
      JoinActionHandler,
      LoadActionHandler,
      LoseFuelActionHandler,
      LoseHeadquartersActionHandler,
      LoseUnitsActionHandler,
      MoveActionHandler,
      NewGameActionHandler,
      NewMapActionHandler,
      RepairAllActionHandler,
      ResignActionHandler,
      SaveAllActionHandler,
      ShutdownActionHandler,
      SpendFuelActionHandler,
      StealthActionHandler,
      SupplyActionHandler,
      SupplyAllActionHandler,
      TransportActionHandler,
      WaitActionHandler,
    ]);
  }

  plan<I extends ActionInput, P extends ActionPlan>(input: I): P | undefined {
    return this.isGameOver(input) ? undefined : super.plan<I, P>(input);
  }

  private isGameOver(input: ActionInput): boolean {
    const { game } = input as Partial<GameObjectInput>;
    return game?.winId !== undefined;
  }
};
