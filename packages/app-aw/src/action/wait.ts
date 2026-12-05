import type { ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type PlayerObject,
  type TransportObject,
  type UnitObject,
  type WaitActionInput,
  type WaitActionPlan,
  type WaitActionResult,
} from "@tac-tics/api-aw";
import { BaseActionHandler } from "@tac-tics/app";
import { isTransported, isPlayerTurn } from "../common/validators";

export const WAIT_ACTION = "wait";

/**
 * Ends the turn of a unit without acting: the unit is marked as acted, so it can neither move nor act again until its player's next turn. Only the player whose turn
 * it is can wait, and a unit that has acted, or that a transporter holds, cannot.
 *
 * The unit may be given where a move not yet saved leaves it. Every other action of a unit can follow a move the same way, so a unit never moves on its own, and once
 * it has moved, it acts or waits right away. A move onto an ally is followed by a join or a load instead, which ends the unit's turn the same way.
 */
export class WaitActionHandler extends BaseActionHandler<WaitActionInput, WaitActionPlan, WaitActionResult> {
  constructor(private objectService: ObjectService) {
    super(WAIT_ACTION);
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
