import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type CaptureActionInput,
  type CaptureActionPlan,
  type CaptureActionResult,
  type CaptureAllowedDefinition,
  type CaptureDefinition,
  type CaptureObject,
  type OutpostObject,
  type PlayerObject,
  type TeamObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";
import { fillNewCapture, generateCaptureId } from "../../common/fillers";
import { getTeammateIdsFromTeams } from "../../common/getters";
import { isTransported, isPlayerTurn } from "../../common/validators";

export const CAPTURE_ACTION = "capture";

/**
 * Captures the outpost a unit stands on for the unit's player, by starting or going on with a capture of it. The unit's capture definition must allow the outpost,
 * the outpost cannot already be held by the unit's player or a teammate, the unit cannot be transported by a transporter, only the player whose turn it is can capture, and a
 * unit that has acted cannot capture.
 *
 * Each capture takes a tenth of the unit's health, rounded up, off the capture object, which starts at 20 health and lasts from turn to turn while
 * the unit stays on the outpost, so the capture is always of the outpost under the unit. A capture brought to 0 health or below is over: the outpost
 * changes hands, and the capture is deleted.
 */
export class CaptureActionHandler implements ActionHandler<CaptureActionInput, CaptureActionPlan, CaptureActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return CAPTURE_ACTION;
  }

  plan(input: CaptureActionInput): CaptureActionPlan | undefined {
    const { game, unit, target } = input;
    if (unit.identifier.gameId !== game.identifier.id || target.identifier.gameId !== game.identifier.id) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    if (!isPlayerTurn(players, unit.playerId, game.playerTurn)) {
      return undefined;
    }

    const teams = [...this.objectService.loadAllFromGame<TeamObject>(AppScope.Team, game.identifier.id).values()];
    if (target.playerId !== undefined && getTeammateIdsFromTeams(teams, unit.playerId).includes(target.playerId)) {
      return undefined;
    }

    const unitDefinition = this.definitionService.get<UnitDefinition>(unit.definition);
    if (!unitDefinition?.capture) {
      return undefined;
    }

    const captureDefinition = this.definitionService.get<CaptureDefinition>(unitDefinition.capture);
    if (!captureDefinition) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id)) {
      return undefined;
    }

    if (!this.canCapture(unit, target, captureDefinition.allowed)) {
      return undefined;
    }

    const capture = unit.captureId
      ? this.objectService.load<CaptureObject>(AppScope.Capture, { id: unit.captureId, gameId: game.identifier.id, unitId: unit.identifier.id })
      : fillNewCapture(game.identifier.id, unit.identifier.id, generateCaptureId([]), captureDefinition.definition);
    if (!capture) {
      return undefined;
    }

    return { name: CAPTURE_ACTION, unit, target, capture, amount: Math.ceil(unit.health / 10) };
  }

  private canCapture(unit: UnitObject, target: OutpostObject, allowed: CaptureAllowedDefinition[]): boolean {
    if (unit.acted) {
      return false;
    }
    if (!allowed.some(({ outpost }) => sameKey(outpost, target.definition))) {
      return false;
    }
    if (!samePosition(unit.position, target.position)) {
      return false;
    }
    return true;
  }

  preview({ unit, target, capture, amount }: CaptureActionPlan): CaptureActionResult {
    const health = capture.health - amount;
    const captured = health <= 0;
    return {
      name: CAPTURE_ACTION,
      unit: { ...unit, acted: true, captureId: captured ? undefined : capture.identifier.id },
      target: captured ? { ...target, playerId: unit.playerId } : target,
      capture: { ...capture, health },
    };
  }

  commit({ unit, target, capture }: CaptureActionResult): boolean {
    if (capture.health <= 0) {
      this.objectService.delete<CaptureObject>(AppScope.Capture, capture.identifier);
      this.objectService.save<OutpostObject>(AppScope.Outpost, target);
    } else {
      this.objectService.save<CaptureObject>(AppScope.Capture, capture);
    }
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    return true;
  }
};
