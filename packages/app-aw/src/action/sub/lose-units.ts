import type { ObjectService, ActionHandler } from "@tac-tics/api";
import {
  AppScope,
  type LoseUnitsActionInput,
  type LoseUnitsActionPlan,
  type LoseUnitsActionResult,
  type OutpostObject,
  type PlayerObject,
  type TeamObject,
  type UnitObject,
  type WinObject,
} from "@tac-tics/api-aw";
import { fillNewWin, generateWinId } from "../../common/fillers";
import { getWinnerFromTeams } from "../../common/getters";

export const LOSE_UNITS_ACTION = "lose-units";

export class LoseUnitsActionHandlerImpl implements ActionHandler<LoseUnitsActionInput, LoseUnitsActionPlan, LoseUnitsActionResult> {
  constructor(private objectService: ObjectService) {}

  getName(): string {
    return LOSE_UNITS_ACTION;
  }

  plan({ game, playerIds }: LoseUnitsActionInput): LoseUnitsActionPlan | undefined {
    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()];
    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()]
      .filter(({ defeated }) => !defeated)
      .map((player) => ({ ...player, defeated: playerIds.includes(player.identifier.id) && !units.some(({ playerId }) => playerId === player.identifier.id) }));
    const defeatedIds = players.filter(({ defeated }) => defeated).map(({ identifier }) => identifier.id);
    if (defeatedIds.length === 0) {
      return undefined;
    }

    const outposts = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values()].filter(
      ({ playerId }) => playerId !== undefined && defeatedIds.includes(playerId),
    );
    const teams = [...this.objectService.loadAllFromGame<TeamObject>(AppScope.Team, game.identifier.id).values()];
    const winner = getWinnerFromTeams(teams, players.filter(({ defeated }) => !defeated).map(({ identifier }) => identifier.id));
    return { name: this.getName(), game, players, outposts, win: winner && this.createWin(game.identifier.id, winner, game.turn) };
  }

  private createWin(gameId: string, winner: Pick<WinObject, "playerId" | "teamId">, turn: number): WinObject {
    const ids = [...this.objectService.loadAllFromGame<WinObject>(AppScope.Win, gameId).values()].map(({ identifier }) => identifier.id);
    return fillNewWin(gameId, generateWinId(ids), { scope: AppScope.Win, name: "units" }, winner, turn, this.getName());
  }

  preview({ name, game, players, outposts, win }: LoseUnitsActionPlan): LoseUnitsActionResult {
    return {
      name,
      game,
      players: players.filter(({ defeated }) => defeated),
      outposts: outposts.map((outpost) => ({ ...outpost, playerId: undefined })),
      win,
    };
  }

  commit({ players, outposts }: LoseUnitsActionResult): boolean {
    for (const outpost of outposts) {
      this.objectService.save<OutpostObject>(AppScope.Outpost, outpost);
    }
    for (const player of players) {
      this.objectService.save<PlayerObject>(AppScope.Player, player);
    }
    return true;
  }
};
