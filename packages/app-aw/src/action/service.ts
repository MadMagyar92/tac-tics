import type { DefinitionService, ObjectService } from "@tac-tics/api";
import { ActionServiceImpl } from "@tac-tics/app";
import { AddFundsActionHandler } from "./add-funds";
import { AttackActionHandler } from "./attack";
import { CaptureActionHandler } from "./capture";
import { DeployActionHandler } from "./deploy";
import { EndTurnActionHandler } from "./end-turn";
import { MoveActionHandler } from "./move";
import { NewGameActionHandler } from "./new-game";
import { NewMapActionHandler } from "./new-map";
import { RepairAllActionHandler } from "./repair-all";
import { ResignActionHandler } from "./resign";
import { SupplyActionHandler } from "./supply";
import { SupplyAllActionHandler } from "./supply-all";
import { TransportActionHandler } from "./transport";

/**
 * Carries out the actions of the game, with handlers that are each made once, on the object and definition services it
 * is given.
 *
 * Only the actions that are carried out on their own have a handler here: the load that a move is made with is not among
 * them.
 */
export class AWActionServiceImpl extends ActionServiceImpl {
  constructor(objectService: ObjectService, definitionService: DefinitionService) {
    super(objectService, definitionService, [
      AddFundsActionHandler,
      AttackActionHandler,
      CaptureActionHandler,
      DeployActionHandler,
      EndTurnActionHandler,
      MoveActionHandler,
      NewGameActionHandler,
      NewMapActionHandler,
      RepairAllActionHandler,
      ResignActionHandler,
      SupplyActionHandler,
      SupplyAllActionHandler,
      TransportActionHandler,
    ]);
  }
};
