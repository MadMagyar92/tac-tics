import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type EndGameActionInput,
  type EndGameActionPlan,
  type EndGameActionResult,
  type GameDefinition,
  type GameObject,
  type OutpostObject,
  type PlayerObject,
  type WinObject,
} from "@tac-tics/api-aw";
import { fillNewWin, generateWinId } from "../../common/fillers";

export const END_GAME_ACTION = "end-game";

/**
 * Ends a game whose turns run out, right after the end of the turn that reaches the turns max of its definition, so every day up to it is played in full. The
 * undefeated player who holds the most outposts wins, and players who tie for the most draw, as on a day limit of Advance Wars By Web.
 *
 * It has no route of its own. The game records the end in a win of the win definition turns, whose reason is the name of this action, with the winner, or no player for a draw, and every action on the
 * game is refused from then on, the start of the turn that follows the end of the turn included.
 */
export class EndGameActionHandler implements ActionHandler<EndGameActionInput, EndGameActionPlan, EndGameActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return END_GAME_ACTION;
  }

  plan({ game }: EndGameActionInput): EndGameActionPlan | undefined {
    const definition = this.definitionService.get<GameDefinition>(game.definition);
    if (!definition || game.turn < definition.turnsMax) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()].filter(({ defeated }) => !defeated);
    const outposts = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values()];
    const winnerId = this.getWinnerIdFromOutposts(players, outposts);
    return { name: END_GAME_ACTION, game, win: this.createWin(game.identifier.id, winnerId, game.turn) };
  }

  private getWinnerIdFromOutposts(players: PlayerObject[], outposts: OutpostObject[]): string | undefined {
    const counts = players.map(({ identifier }) => outposts.filter(({ playerId }) => playerId === identifier.id).length);
    const leaders = players.filter((_player, index) => counts[index] === Math.max(...counts));
    return leaders.length === 1 ? leaders[0].identifier.id : undefined;
  }

  private createWin(gameId: string, playerId: string | undefined, turn: number): WinObject {
    const ids = [...this.objectService.loadAllFromGame<WinObject>(AppScope.Win, gameId).values()].map(({ identifier }) => identifier.id);
    return fillNewWin(gameId, generateWinId(ids), { scope: AppScope.Win, name: "turns" }, playerId, turn, END_GAME_ACTION);
  }

  preview({ game, win }: EndGameActionPlan): EndGameActionResult {
    return { name: END_GAME_ACTION, game: { ...game, winId: win.identifier.id }, win };
  }

  commit({ game, win }: EndGameActionResult): boolean {
    this.objectService.save<WinObject>(AppScope.Win, win);
    this.objectService.save<GameObject>(AppScope.Game, game);
    return true;
  }
};
