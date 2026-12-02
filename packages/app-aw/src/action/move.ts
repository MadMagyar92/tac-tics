import type { DefinitionService, ObjectService, Position } from "@tac-tics/api";
import {
  AppScope,
  type CaptureObject,
  type MoveActionInput,
  type MoveActionPlan,
  type MoveActionResult,
  type MoveDefinition,
  type MoveObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { BaseActionHandler, samePosition } from "@tac-tics/app";
import { getMoveCost, getUnitAtPosition } from "../common/getters";
import { inMoveRange, isLoaded, sameGame } from "../common/validators";
import { LOAD_ACTION, LoadActionHandler } from "./load";

export const MOVE_ACTION = "move";

/**
 * Moves a unit along a path of terrain, one square at a time. Each square must be next to the one before it, on the map or an outpost of
 * the game, and one the unit's move can enter for no more than its fuel. The whole path must fit within the unit's move range and its fuel,
 * no square of it may hold an enemy, its last square may hold no other unit but an ally transporter the load handler can load the unit into,
 * and a unit that has moved or acted, or that a transporter holds, cannot move again.
 *
 * An enemy on the next square of the path interrupts the move: the unit stops where it is, spends only the fuel of the
 * squares it moved through, and still counts as moved, even when it never left its square. A move that ends on a
 * transporter loads the unit into it, off the map, unless the move is interrupted, and the units the unit holds go with it.
 * A unit that leaves the outpost it is capturing gives up its capture, which is deleted, so the capture starts over.
 */
export class MoveActionHandler extends BaseActionHandler<MoveActionInput, MoveActionPlan, MoveActionResult> {
  private readonly loadHandler: LoadActionHandler;

  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {
    super(MOVE_ACTION);
    this.loadHandler = new LoadActionHandler(objectService, definitionService);
  }

  plan(input: MoveActionInput): MoveActionPlan | undefined {
    const { game, unit, targets } = input;
    if (targets.length === 0) {
      return undefined;
    }

    if (unit.identifier.gameId !== game.identifier.id || unit.moved || unit.acted) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isLoaded(transports, unit.identifier.id)) {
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

    const units = this.getOthersFromGame(game.identifier.id, unit.identifier.id);
    const costs: number[] = [];
    const others: UnitObject[] = [];
    let walker = unit;
    for (const target of targets) {
      const cost = getMoveCost(moveDefinition, target);
      const other = getUnitAtPosition(units, target.position);
      if (!sameGame(game, target) || !inMoveRange(walker, target) || cost === undefined || cost > move.fuel || (other && other.playerId !== unit.playerId)) {
        return undefined;
      }
      costs.push(cost);
      if (other) {
        others.push(other);
      }
      walker = this.moveUnit(walker, target.position);
    }

    const total = this.sumCosts(costs);
    if (total > unitDefinition.moveMax || total > move.fuel) {
      return undefined;
    }

    const transporter = getUnitAtPosition(units, walker.position);
    const loadPlan = transporter && this.loadHandler.plan({ name: LOAD_ACTION, game, unit: walker, target: transporter });
    if (transporter && !loadPlan) {
      return undefined;
    }

    const capture = unit.captureId ? this.objectService.load<CaptureObject>(AppScope.Capture, { id: unit.captureId, gameId: game.identifier.id, unitId: unit.identifier.id }) : undefined;
    return { name: MOVE_ACTION, unit, targets, move, others, costs, transport: loadPlan?.transport, capture };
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

  preview({ unit, targets, move, others, costs, transport, capture }: MoveActionPlan): MoveActionResult {
    let walker = unit;
    let fuel = move.fuel;
    let interrupted = false;
    for (const [index, target] of targets.entries()) {
      const other = getUnitAtPosition(others, target.position);
      if (other && other.playerId !== unit.playerId) {
        interrupted = true;
        break;
      }
      walker = this.moveUnit(walker, target.position);
      fuel -= costs[index];
    }
    const moved = { ...walker, moved: true };
    const transporter = interrupted ? undefined : getUnitAtPosition(others, moved.position);
    const loadResult = transporter && transport && this.loadHandler.preview({ name: LOAD_ACTION, unit: moved, target: transporter, transport });
    const result = loadResult?.unit ?? moved;
    const left = !samePosition(result.position, unit.position);
    return {
      name: MOVE_ACTION,
      unit: left ? { ...result, captureId: undefined } : result,
      move: { ...move, fuel },
      interrupted,
      transport: loadResult?.transport,
      capture: left ? capture : undefined,
    };
  }

  commit({ unit, move, transport, capture }: MoveActionResult): boolean {
    this.objectService.save<MoveObject>(AppScope.Move, move);
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    if (transport) {
      this.objectService.save<TransportObject>(AppScope.Transport, transport);
    }
    if (capture) {
      this.objectService.delete<CaptureObject>(AppScope.Capture, capture.identifier);
    }
    return true;
  }
};
