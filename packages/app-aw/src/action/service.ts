import type { ActionInput, ActionPlan, DefinitionService, ObjectService } from "@tac-tics/api";
import type { GameObjectInput } from "@tac-tics/api-aw";
import { ActionServiceImpl } from "@tac-tics/app";
import { AttackActionHandlerImpl } from "./command/attack";
import { CaptureActionHandlerImpl } from "./command/capture";
import { JoinActionHandlerImpl } from "./command/join";
import { LoadActionHandlerImpl } from "./command/load";
import { MoveActionHandlerImpl } from "./command/move";
import { StealthActionHandlerImpl } from "./command/stealth";
import { SupplyActionHandlerImpl } from "./command/supply";
import { TransportActionHandlerImpl } from "./command/transport";
import { WaitActionHandlerImpl } from "./command/wait";
import { DeployActionHandlerImpl } from "./deploy";
import { EndTurnActionHandlerImpl } from "./end-turn";
import { NewGameActionHandlerImpl } from "./new-game";
import { NewMapActionHandlerImpl } from "./new-map";
import { SaveGameActionHandlerImpl } from "./passive/save-game";
import { StartTurnActionHandlerImpl } from "./passive/start-turn";
import { ResignActionHandlerImpl } from "./resign";
import { ShutdownActionHandlerImpl } from "./shutdown";

export class AWActionServiceImpl extends ActionServiceImpl {
  constructor(objectService: ObjectService, definitionService: DefinitionService) {
    super(objectService, definitionService, [
      AttackActionHandlerImpl,
      CaptureActionHandlerImpl,
      DeployActionHandlerImpl,
      EndTurnActionHandlerImpl,
      JoinActionHandlerImpl,
      LoadActionHandlerImpl,
      MoveActionHandlerImpl,
      NewGameActionHandlerImpl,
      NewMapActionHandlerImpl,
      ResignActionHandlerImpl,
      SaveGameActionHandlerImpl,
      ShutdownActionHandlerImpl,
      StartTurnActionHandlerImpl,
      StealthActionHandlerImpl,
      SupplyActionHandlerImpl,
      TransportActionHandlerImpl,
      WaitActionHandlerImpl,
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
