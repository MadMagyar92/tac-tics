import type { ActionHandler, DefinitionService, ObjectService, Position } from "@tac-tics/api";
import {
  AppScope,
  type CaptureObject,
  type MoveActionInput,
  type MoveActionPlan,
  type MoveActionResult,
  type MoveDefinition,
  type MoveObject,
  type TeamObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { samePosition } from "@tac-tics/app";
import { getMoveCost, getTeammateIdsFromTeams, getUnitAtPosition } from "../../common/getters";
import { inMoveRange, isTransported, isVisibleTo, sameGame } from "../../common/validators";

export const MOVE_ACTION = "move";

/**
 * Moves a unit along a path of terrain, one square at a time, for the action the unit takes at the end of it: the route of the action plans the move
 * first, then the action on the unit the move leaves, so a move has no route of its own. Each square must be next to the one before it, on the map or an outpost of
 * the game, and one the unit's move can enter for no more than its fuel. The whole path must fit within the unit's move range and its fuel,
 * no square of it may hold an enemy the unit's player can see, one of a player on another team, though it may pass the units of teammates, its last square may hold
 * no other unit they can see but an ally, and only for a move that may end on one, such as the move that joins or loads, and a unit that has moved or acted, or that
 * a transporter holds, cannot move again.
 *
 * An enemy the player cannot see on the next square of the path, such as a dived sub none of their team's units is next to, interrupts the move: the unit stops where it is, spends only the fuel of the
 * squares it moved through, and still counts as moved, even when it never left its square. A move that ends on an ally leaves the unit on the ally's
 * square, for the action after it to take the unit off, as a join or a load does. A unit that leaves the outpost it is capturing gives up its capture, which is
 * deleted, so the capture starts over.
 */
export class MoveActionHandler implements ActionHandler<MoveActionInput, MoveActionPlan, MoveActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return MOVE_ACTION;
  }

  plan(input: MoveActionInput): MoveActionPlan | undefined {
    const { game, unit, targets, canEndOnAlly } = input;
    if (targets.length === 0) {
      return undefined;
    }

    if (unit.identifier.gameId !== game.identifier.id || unit.moved || unit.acted) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id)) {
      return undefined;
    }

    const unitDefinition = this.definitionService.get<UnitDefinition>(unit.definition);
    if (!unitDefinition) {
      return undefined;
    }

    const move = this.objectService.load<MoveObject>(AppScope.Move, { id: unit.moveId, gameId: game.identifier.id, unitId: unit.identifier.id });
    if (!move) {
      return undefined;
    }

    const moveDefinition = this.definitionService.get<MoveDefinition>(move.definition);
    if (!moveDefinition) {
      return undefined;
    }

    const teammateIds = getTeammateIdsFromTeams([...this.objectService.loadAllFromGame<TeamObject>(AppScope.Team, game.identifier.id).values()], unit.playerId);
    const units = this.getOthersFromGame(game.identifier.id, unit.identifier.id);
    const visible = units.filter((other) => isVisibleTo(other, teammateIds, [unit, ...units]));
    const hidden = units.filter((other) => !visible.includes(other));
    const costs: number[] = [];
    const others: UnitObject[] = [];
    let walker = unit;
    for (const target of targets) {
      const cost = getMoveCost(moveDefinition, target);
      const other = getUnitAtPosition(visible, target.position);
      if (!sameGame(game, target) || !inMoveRange(walker, target) || cost === undefined || cost > move.fuel || (other && !teammateIds.includes(other.playerId))) {
        return undefined;
      }
      costs.push(cost);
      const blocker = getUnitAtPosition(hidden, target.position);
      if (blocker) {
        others.push(blocker);
      }
      walker = this.moveUnit(walker, target.position);
    }

    const total = this.sumCosts(costs);
    if (total > unitDefinition.moveMax || total > move.fuel) {
      return undefined;
    }

    if (!canEndOnAlly && getUnitAtPosition(visible, walker.position)) {
      return undefined;
    }

    const capture = unit.captureId ? this.objectService.load<CaptureObject>(AppScope.Capture, { id: unit.captureId, gameId: game.identifier.id, unitId: unit.identifier.id }) : undefined;
    return { name: MOVE_ACTION, unit, targets, move, others, costs, capture };
  }

  private getOthersFromGame(gameId: string, unitId: string): UnitObject[] {
    return [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, gameId).values()].filter(({ identifier }) => identifier.id !== unitId);
  }

  private moveUnit(unit: UnitObject, position: Position): UnitObject {
    return { ...unit, position: { ...position } };
  }

  private sumCosts(costs: number[]): number {
    return costs.reduce((total, cost) => total + cost, 0);
  }

  preview({ unit, targets, move, others, costs, capture }: MoveActionPlan): MoveActionResult {
    let walker = unit;
    let fuel = move.fuel;
    let interrupted = false;
    for (const [index, target] of targets.entries()) {
      if (getUnitAtPosition(others, target.position)) {
        interrupted = true;
        break;
      }
      walker = this.moveUnit(walker, target.position);
      fuel -= costs[index];
    }
    const moved = { ...walker, moved: true };
    const left = !samePosition(moved.position, unit.position);
    return {
      name: MOVE_ACTION,
      unit: left ? { ...moved, captureId: undefined } : moved,
      move: { ...move, fuel },
      interrupted,
      capture: left ? capture : undefined,
    };
  }

  commit({ unit, move, capture }: MoveActionResult): boolean {
    this.objectService.save<MoveObject>(AppScope.Move, move);
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    if (capture) {
      this.objectService.delete<CaptureObject>(AppScope.Capture, capture.identifier);
    }
    return true;
  }
};
