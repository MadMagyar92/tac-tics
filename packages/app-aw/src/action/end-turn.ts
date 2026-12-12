import type { ActionHandler, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type EndTurnActionInput,
  type EndTurnActionPlan,
  type EndTurnActionResult,
  type GameObject,
  type PlayerObject,
  type UnitObject,
} from "@tac-tics/api-aw";

export const END_TURN_ACTION = "end-turn";

/**
 * Hands the turn of a game to the undefeated player with the next order, or to the first on the next turn after the last, and makes the units of that
 * player ready to move and act again.
 *
 * Ending a turn neither spends fuel, funds, repairs nor supplies anything: the daily fuel, the funds, the repair of all units and the supply of all units
 * of the next player do, and are carried out right after the end of the turn is.
 */
export class EndTurnActionHandler implements ActionHandler<EndTurnActionInput, EndTurnActionPlan, EndTurnActionResult> {
  constructor(private objectService: ObjectService) {}

  getName(): string {
    return END_TURN_ACTION;
  }

  plan(input: EndTurnActionInput): EndTurnActionPlan | undefined {
    const { game } = input;
    const players = this.getPlayersFromGame(game.identifier.id);
    if (players.length === 0) {
      return undefined;
    }

    const player = this.getNextPlayer(players, game.playerTurn);
    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ playerId }) => playerId === player.identifier.id);
    return { name: END_TURN_ACTION, game, player, units };
  }

  private getPlayersFromGame(gameId: string): PlayerObject[] {
    return [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, gameId).values()].filter(({ defeated }) => !defeated);
  }

  private getNextPlayer(players: PlayerObject[], playerTurn: number): PlayerObject {
    const ordered = [...players].sort((a, b) => a.order - b.order);
    return ordered.find((player) => player.order > playerTurn) ?? ordered[0];
  }

  preview({ game, player, units }: EndTurnActionPlan): EndTurnActionResult {
    const turn = player.order > game.playerTurn ? game.turn : game.turn + 1;
    return {
      name: END_TURN_ACTION,
      game: { ...game, turn, playerTurn: player.order },
      units: units.map((unit) => ({ ...unit, moved: false, acted: false })),
    };
  }

  commit({ game, units }: EndTurnActionResult): boolean {
    this.objectService.save<GameObject>(AppScope.Game, game);
    for (const unit of units) {
      this.objectService.save<UnitObject>(AppScope.Unit, unit);
    }
    return true;
  }
};
