import type { ObjectService } from "@tac-tics/api";
import {
  type AddFundsActionInput,
  type AddFundsActionPlan,
  type AddFundsActionResult,
  AppScope,
  type OutpostObject,
  type PlayerObject,
} from "@tac-tics/api-aw";
import { BaseActionHandler } from "@tac-tics/app";

export const ADD_FUNDS_ACTION = "add-funds";

const OUTPOST_FUNDS = 1000;

/**
 * Adds funds to the player whose order the game has the turn of, right after the end of the turn before it: 1000 for each outpost they hold, such as a
 * city, a factory or their headquarters. The repair of all their units follows it, so the funds are there to pay for its repairs.
 *
 * It has no route of its own. A player who holds no outposts is given nothing, and a game in which no player has the order of the turn cannot be funded.
 */
export class AddFundsActionHandler extends BaseActionHandler<AddFundsActionInput, AddFundsActionPlan, AddFundsActionResult> {
  constructor(private objectService: ObjectService) {
    super(ADD_FUNDS_ACTION);
  }

  plan(input: AddFundsActionInput): AddFundsActionPlan | undefined {
    const { game } = input;
    const player = this.getPlayerFromGame(game.identifier.id, game.playerTurn);
    if (!player) {
      return undefined;
    }

    const outposts = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values()].filter(({ playerId }) => playerId === player.identifier.id);
    return { name: ADD_FUNDS_ACTION, player, funds: outposts.length * OUTPOST_FUNDS };
  }

  private getPlayerFromGame(gameId: string, playerTurn: number): PlayerObject | undefined {
    return [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, gameId).values()].find(({ order }) => order === playerTurn);
  }

  preview({ player, funds }: AddFundsActionPlan): AddFundsActionResult {
    return { name: ADD_FUNDS_ACTION, player: { ...player, funds: player.funds + funds } };
  }

  commit({ player }: AddFundsActionResult): boolean {
    this.objectService.save<PlayerObject>(AppScope.Player, player);
    return true;
  }
};
