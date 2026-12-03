import type { ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type AttackObject,
  type CaptureObject,
  type MoveObject,
  type OutpostObject,
  type PlayerObject,
  type ResignActionInput,
  type ResignActionPlan,
  type ResignActionResult,
  type SupplyObject,
  type TransportObject,
  type UnitObject,
} from "@tac-tics/api-aw";
import { BaseActionHandler } from "@tac-tics/app";
import { END_TURN_ACTION, EndTurnActionHandler } from "./end-turn";

export const RESIGN_ACTION = "resign";

/**
 * Resigns the player whose order the game has the turn of, who leaves the game: their units go, along with the move, the attacks, the capture, the supply
 * and the transport of each, their outposts are left to no player, and the turn passes to the next player, as the end of the turn would pass it.
 *
 * Like the end of a turn, it is followed by the funds, the repair of all units and the supply of all units of the next player. A game in which no player
 * has the order of the turn has no one to resign, and the last player of a game cannot resign, since no one would be left to take the turn.
 */
export class ResignActionHandler extends BaseActionHandler<ResignActionInput, ResignActionPlan, ResignActionResult> {
  private readonly endTurnHandler: EndTurnActionHandler;

  constructor(private objectService: ObjectService) {
    super(RESIGN_ACTION);
    this.endTurnHandler = new EndTurnActionHandler(objectService);
  }

  plan(input: ResignActionInput): ResignActionPlan | undefined {
    const { game } = input;
    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    const player = players.find(({ order }) => order === game.playerTurn);
    if (!player || players.length < 2) {
      return undefined;
    }

    const endTurn = this.endTurnHandler.plan({ name: END_TURN_ACTION, game });
    if (!endTurn) {
      return undefined;
    }

    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ playerId }) => playerId === player.identifier.id);
    const outposts = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values()].filter(({ playerId }) => playerId === player.identifier.id);
    return { name: RESIGN_ACTION, player, units, outposts, endTurn };
  }

  preview({ player, units, outposts, endTurn }: ResignActionPlan): ResignActionResult {
    return {
      name: RESIGN_ACTION,
      player,
      units,
      outposts: outposts.map((outpost) => ({ ...outpost, playerId: undefined })),
      endTurn: this.endTurnHandler.preview(endTurn),
    };
  }

  commit({ player, units, outposts, endTurn }: ResignActionResult): boolean {
    for (const unit of units) {
      this.deleteUnit(unit);
    }
    for (const outpost of outposts) {
      this.objectService.save<OutpostObject>(AppScope.Outpost, outpost);
    }
    this.objectService.delete<PlayerObject>(AppScope.Player, player.identifier);
    return this.endTurnHandler.commit(endTurn);
  }

  private deleteUnit(unit: UnitObject): void {
    const { id: unitId, gameId } = unit.identifier;
    this.objectService.delete<UnitObject>(AppScope.Unit, unit.identifier);
    this.objectService.delete<MoveObject>(AppScope.Move, { id: unit.moveId, gameId, unitId });
    for (const id of unit.attackIds) {
      this.objectService.delete<AttackObject>(AppScope.Attack, { id, gameId, unitId });
    }
    if (unit.captureId) {
      this.objectService.delete<CaptureObject>(AppScope.Capture, { id: unit.captureId, gameId, unitId });
    }
    if (unit.supplyId) {
      this.objectService.delete<SupplyObject>(AppScope.Supply, { id: unit.supplyId, gameId, unitId });
    }
    if (unit.transportId) {
      this.objectService.delete<TransportObject>(AppScope.Transport, { id: unit.transportId, gameId, unitId });
    }
  }
};
