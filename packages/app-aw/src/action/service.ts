import type { DefinitionService, ObjectService } from "@tac-tics/api";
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
import { LoseFuelActionHandler } from "./passive/lose-fuel";
import { LoseHeadquartersActionHandler } from "./passive/lose-headquarters";
import { LoseUnitsActionHandler } from "./passive/lose-units";
import { RepairAllActionHandler } from "./passive/repair-all";
import { SpendFuelActionHandler } from "./passive/spend-fuel";
import { SupplyAllActionHandler } from "./passive/supply-all";
import { ResignActionHandler } from "./resign";

/**
 * Carries out the actions of the game, with handlers that are each made once, on the object and definition services it
 * is given.
 *
 * The move that each action of a unit can be carried out after has a handler here, though no route of its own, since the route of the action
 * plans it first.
 */
export class AWActionServiceImpl extends ActionServiceImpl {
  constructor(objectService: ObjectService, definitionService: DefinitionService) {
    super(objectService, definitionService, [
      AddFundsActionHandler,
      AttackActionHandler,
      CaptureActionHandler,
      DeployActionHandler,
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
      SpendFuelActionHandler,
      StealthActionHandler,
      SupplyActionHandler,
      SupplyAllActionHandler,
      TransportActionHandler,
      WaitActionHandler,
    ]);
  }
};
