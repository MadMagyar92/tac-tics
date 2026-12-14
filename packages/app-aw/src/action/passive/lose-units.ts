import type { ActionHandler, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type GameObject,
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

/**
 * Defeats the players an attack leaves with no units, right after the attack: the player of the target it destroys, or of the attacker a counterattack
 * destroys, once that was the last of their units, so the attack can defeat either side. Every player not yet defeated is checked at once and flagged as
 * defeated or not, and the outposts of each player it defeats are left to no player.
 *
 * It has no route of its own. A player who lost no unit to the attack is never defeated by it, even one who holds no units, such as a player who has yet to
 * deploy any, and once the players left undefeated are all teammates, or a single player is left in a free-for-all, the game records their team, or them, as its winner, in a win of the win definition units,
 * whose reason is the name of this action.
 */
export class LoseUnitsActionHandler implements ActionHandler<LoseUnitsActionInput, LoseUnitsActionPlan, LoseUnitsActionResult> {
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
      game: { ...game, winId: win?.identifier.id ?? game.winId },
      players: players.filter(({ defeated }) => defeated),
      outposts: outposts.map((outpost) => ({ ...outpost, playerId: undefined })),
      win,
    };
  }

  commit({ game, players, outposts, win }: LoseUnitsActionResult): boolean {
    for (const outpost of outposts) {
      this.objectService.save<OutpostObject>(AppScope.Outpost, outpost);
    }
    for (const player of players) {
      this.objectService.save<PlayerObject>(AppScope.Player, player);
    }
    if (win) {
      this.objectService.save<WinObject>(AppScope.Win, win);
    }
    this.objectService.save<GameObject>(AppScope.Game, game);
    return true;
  }
};
