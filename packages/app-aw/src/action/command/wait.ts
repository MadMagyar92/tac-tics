import type { ActionHandler, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type PlayerObject,
  type TransportObject,
  type UnitObject,
  type WaitActionInput,
  type WaitActionPlan,
  type WaitActionResult,
} from "@tac-tics/api-aw";
import { isTransported, isPlayerTurn } from "../../common/validators";

export const WAIT_ACTION = "wait";

export class WaitActionHandlerImpl implements ActionHandler<WaitActionInput, WaitActionPlan, WaitActionResult> {
  constructor(private objectService: ObjectService) {}

  getName(): string {
    return WAIT_ACTION;
  }

  plan(input: WaitActionInput): WaitActionPlan | undefined {
    const { game, unit } = input;
    if (unit.identifier.gameId !== game.identifier.id || unit.acted) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    if (!isPlayerTurn(players, unit.playerId, game.playerTurn)) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id)) {
      return undefined;
    }

    return { name: WAIT_ACTION, unit };
  }

  preview({ unit }: WaitActionPlan): WaitActionResult {
    return { name: WAIT_ACTION, unit: { ...unit, acted: true } };
  }

  commit({ unit }: WaitActionResult): boolean {
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    return true;
  }
};
