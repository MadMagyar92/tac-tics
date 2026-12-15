import type { ActionHandler, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type EndTurnActionInput,
  type EndTurnActionSubPlan,
  type EndTurnActionSubResult,
  type GameObject,
  type PlayerObject,
  type UnitObject,
} from "@tac-tics/api-aw";

export const END_TURN_ACTION = "end-turn";

export class EndTurnActionSubHandlerImpl implements ActionHandler<EndTurnActionInput, EndTurnActionSubPlan, EndTurnActionSubResult> {
  constructor(private objectService: ObjectService) {}

  getName(): string {
    return END_TURN_ACTION;
  }

  plan(input: EndTurnActionInput): EndTurnActionSubPlan | undefined {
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

  preview({ game, player, units }: EndTurnActionSubPlan): EndTurnActionSubResult {
    const turn = player.order > game.playerTurn ? game.turn : game.turn + 1;
    return {
      name: END_TURN_ACTION,
      game: { ...game, turn, playerTurn: player.order },
      units: units.map((unit) => ({ ...unit, moved: false, acted: false })),
    };
  }

  commit({ game, units }: EndTurnActionSubResult): boolean {
    this.objectService.save<GameObject>(AppScope.Game, game);
    for (const unit of units) {
      this.objectService.save<UnitObject>(AppScope.Unit, unit);
    }
    return true;
  }
};
