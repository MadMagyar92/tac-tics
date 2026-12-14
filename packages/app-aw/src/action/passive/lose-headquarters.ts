import type { ActionHandler, DefinitionKey, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type GameObject,
  type LoseHeadquartersActionInput,
  type LoseHeadquartersActionPlan,
  type LoseHeadquartersActionResult,
  type OutpostDefinition,
  type OutpostObject,
  type PlayerObject,
  type TeamObject,
  type UnitObject,
  type WinObject,
} from "@tac-tics/api-aw";
import { deleteUnit } from "../../common/deleters";
import { fillNewWin, generateWinId } from "../../common/fillers";
import { getWinnerFromTeams } from "../../common/getters";

export const LOSE_HEADQUARTERS_ACTION = "lose-headquarters";

/**
 * Defeats every player left with no headquarters, right after a capture is completed: an outpost is a headquarters when its definition says so. Every
 * player not yet defeated is checked at once and flagged as defeated or not, the units of each player it defeats go, along with everything each holds, and
 * their outposts are given to the player who captured.
 *
 * It has no route of its own. Once the players left undefeated are all teammates, or a single player is left in a free-for-all, the game records their team, or them, as its winner, in a win
 * of the win definition headquarters, whose reason is the name of this action; until then, the turn of the capturer goes on.
 */
export class LoseHeadquartersActionHandler implements ActionHandler<LoseHeadquartersActionInput, LoseHeadquartersActionPlan, LoseHeadquartersActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return LOSE_HEADQUARTERS_ACTION;
  }

  plan({ game, playerId }: LoseHeadquartersActionInput): LoseHeadquartersActionPlan | undefined {
    const outposts = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values()];
    const headquarters = outposts.filter(({ definition }) => this.isHeadquarters(definition));
    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()]
      .filter(({ defeated }) => !defeated)
      .map((player) => ({ ...player, defeated: !headquarters.some((outpost) => outpost.playerId === player.identifier.id) }));
    const defeatedIds = players.filter(({ defeated }) => defeated).map(({ identifier }) => identifier.id);
    if (defeatedIds.length === 0) {
      return undefined;
    }

    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter((unit) => defeatedIds.includes(unit.playerId));
    const held = outposts.filter((outpost) => outpost.playerId !== undefined && defeatedIds.includes(outpost.playerId));
    const teams = [...this.objectService.loadAllFromGame<TeamObject>(AppScope.Team, game.identifier.id).values()];
    const winner = getWinnerFromTeams(teams, players.filter(({ defeated }) => !defeated).map(({ identifier }) => identifier.id));
    const win = winner && this.createWin(game.identifier.id, winner, game.turn);
    return { name: LOSE_HEADQUARTERS_ACTION, game, playerId, players, units, outposts: held, win };
  }

  private isHeadquarters(definition: DefinitionKey): boolean {
    return this.definitionService.get<OutpostDefinition>(definition)?.headquarters ?? false;
  }

  private createWin(gameId: string, winner: Pick<WinObject, "playerId" | "teamId">, turn: number): WinObject {
    const ids = [...this.objectService.loadAllFromGame<WinObject>(AppScope.Win, gameId).values()].map(({ identifier }) => identifier.id);
    return fillNewWin(gameId, generateWinId(ids), { scope: AppScope.Win, name: "headquarters" }, winner, turn, LOSE_HEADQUARTERS_ACTION);
  }

  preview({ game, playerId, players, units, outposts, win }: LoseHeadquartersActionPlan): LoseHeadquartersActionResult {
    return {
      name: LOSE_HEADQUARTERS_ACTION,
      game: { ...game, winId: win?.identifier.id ?? game.winId },
      players: players.filter(({ defeated }) => defeated),
      units,
      outposts: outposts.map((outpost) => ({ ...outpost, playerId })),
      win,
    };
  }

  commit({ game, players, units, outposts, win }: LoseHeadquartersActionResult): boolean {
    for (const unit of units) {
      deleteUnit(this.objectService, unit);
    }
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
