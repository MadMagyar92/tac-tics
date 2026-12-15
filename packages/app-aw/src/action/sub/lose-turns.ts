import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type GameDefinition,
  type LoseTurnsActionInput,
  type LoseTurnsActionPlan,
  type LoseTurnsActionResult,
  type OutpostObject,
  type PlayerObject,
  type TeamObject,
  type WinObject,
} from "@tac-tics/api-aw";
import { fillNewWin, generateWinId } from "../../common/fillers";
import { getTeammateIdsFromTeams, getWinnerFromTeams } from "../../common/getters";

export const LOSE_TURNS_ACTION = "lose-turns";

export class LoseTurnsActionHandlerImpl implements ActionHandler<LoseTurnsActionInput, LoseTurnsActionPlan, LoseTurnsActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return LOSE_TURNS_ACTION;
  }

  plan({ game }: LoseTurnsActionInput): LoseTurnsActionPlan | undefined {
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
    return { name: LOSE_TURNS_ACTION, game, win: this.createWin(game.identifier.id, winner, game.turn) };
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
    return fillNewWin(gameId, generateWinId(ids), { scope: AppScope.Win, name: "turns" }, winner, turn, LOSE_TURNS_ACTION);
  }

  preview({ game, win }: LoseTurnsActionPlan): LoseTurnsActionResult {
    return { name: LOSE_TURNS_ACTION, game, win };
  }

  commit(_result: LoseTurnsActionResult): boolean {
    return true;
  }
};
