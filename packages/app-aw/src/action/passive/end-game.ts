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
  type TeamObject,
  type WinObject,
} from "@tac-tics/api-aw";
import { fillNewWin, generateWinId } from "../../common/fillers";
import { getTeammateIdsFromTeams, getWinnerFromTeams } from "../../common/getters";

export const END_GAME_ACTION = "end-game";

/**
 * Ends a game whose turns run out, right after the end of the turn that reaches the turns max of its definition, so every day up to it is played in full. The
 * team with players left undefeated whose players hold the most outposts wins, or the undefeated player who holds the most in a free-for-all, and teams or players
 * who tie for the most draw, as on a day limit of Advance Wars By Web.
 *
 * It has no route of its own. The game records the end in a win of the win definition turns, whose reason is the name of this action, with the winner, or none for a
 * draw, and every action on the game is refused from then on, the start of the turn that follows the end of the turn included.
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

    const playerIds = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()]
      .filter(({ defeated }) => !defeated)
      .map(({ identifier }) => identifier.id);
    const teams = [...this.objectService.loadAllFromGame<TeamObject>(AppScope.Team, game.identifier.id).values()];
    const outposts = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values()];
    const winner = getWinnerFromTeams(teams, this.getLeaderIdsFromOutposts(teams, playerIds, outposts)) ?? { playerId: undefined, teamId: undefined };
    return { name: END_GAME_ACTION, game, win: this.createWin(game.identifier.id, winner, game.turn) };
  }

  private getLeaderIdsFromOutposts(teams: TeamObject[], playerIds: string[], outposts: OutpostObject[]): string[] {
    const counts = playerIds.map((id) => this.countOutpostsFromPlayers(outposts, getTeammateIdsFromTeams(teams, id)));
    return playerIds.filter((_id, index) => counts[index] === Math.max(...counts));
  }

  private countOutpostsFromPlayers(outposts: OutpostObject[], playerIds: string[]): number {
    return outposts.filter(({ playerId }) => playerId !== undefined && playerIds.includes(playerId)).length;
  }

  private createWin(gameId: string, winner: Pick<WinObject, "playerId" | "teamId">, turn: number): WinObject {
    const ids = [...this.objectService.loadAllFromGame<WinObject>(AppScope.Win, gameId).values()].map(({ identifier }) => identifier.id);
    return fillNewWin(gameId, generateWinId(ids), { scope: AppScope.Win, name: "turns" }, winner, turn, END_GAME_ACTION);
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
