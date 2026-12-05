import type { DefinitionService, ObjectService } from "@tac-tics/api";
import { ActionServiceImpl } from "@tac-tics/app";
import { AddFundsActionHandler } from "./add-funds";
import { AttackActionHandler } from "./attack";
import { CaptureActionHandler } from "./capture";
import { DeployActionHandler } from "./deploy";
import { EndTurnActionHandler } from "./end-turn";
import { JoinActionHandler } from "./join";
import { LoadActionHandler } from "./load";
import { MoveActionHandler } from "./move";
import { NewGameActionHandler } from "./new-game";
import { NewMapActionHandler } from "./new-map";
import { RepairAllActionHandler } from "./repair-all";
import { ResignActionHandler } from "./resign";
import { SupplyActionHandler } from "./supply";
import { SupplyAllActionHandler } from "./supply-all";
import { TransportActionHandler } from "./transport";
import { WaitActionHandler } from "./wait";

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
      MoveActionHandler,
      NewGameActionHandler,
      NewMapActionHandler,
      RepairAllActionHandler,
      ResignActionHandler,
      SupplyActionHandler,
      SupplyAllActionHandler,
      TransportActionHandler,
      WaitActionHandler,
    ]);
  }
};
