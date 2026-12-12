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
  type UnitObject,
} from "@tac-tics/api-aw";
import { deleteUnit } from "../../common/deleters";
import { getWinnerIdFromPlayers } from "../../common/getters";

export const LOSE_HEADQUARTERS_ACTION = "lose-headquarters";

/**
 * Defeats every player left with no headquarters, right after a capture is completed: an outpost is a headquarters when its definition says so. Every
 * player not yet defeated is checked at once and flagged as defeated or not, the units of each player it defeats go, along with everything each holds, and
 * their outposts are given to the player who captured.
 *
 * It has no route of its own. Once a single player is left undefeated, the game records them as its winner, and the turn of the capturer goes on.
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
    return { name: LOSE_HEADQUARTERS_ACTION, game, playerId, players, units, outposts: held };
  }

  private isHeadquarters(definition: DefinitionKey): boolean {
    return this.definitionService.get<OutpostDefinition>(definition)?.headquarters ?? false;
  }

  preview({ game, playerId, players, units, outposts }: LoseHeadquartersActionPlan): LoseHeadquartersActionResult {
    return {
      name: LOSE_HEADQUARTERS_ACTION,
      game: { ...game, winnerId: getWinnerIdFromPlayers(players) ?? game.winnerId },
      players: players.filter(({ defeated }) => defeated),
      units,
      outposts: outposts.map((outpost) => ({ ...outpost, playerId })),
    };
  }

  commit({ game, players, units, outposts }: LoseHeadquartersActionResult): boolean {
    for (const unit of units) {
      deleteUnit(this.objectService, unit);
    }
    for (const outpost of outposts) {
      this.objectService.save<OutpostObject>(AppScope.Outpost, outpost);
    }
    for (const player of players) {
      this.objectService.save<PlayerObject>(AppScope.Player, player);
    }
    this.objectService.save<GameObject>(AppScope.Game, game);
    return true;
  }
};
