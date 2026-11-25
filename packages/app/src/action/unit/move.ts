import {
  BaseActionService,
  type DefinitionService,
  type MoveActionInput,
  type MoveActionOutput,
  type MoveActionPlan,
  type MoveActionResult,
  type MovementDefinition,
  type MovementObject,
  type ObjectService,
  Scope,
  type TransportObject,
  type UnitObject,
} from "@tac-tics/api";
import { canMove, getMoveCost, getUnitAtPosition, isInGame, isLoaded } from "../../common";

export const MOVE_ACTION = { scope: "action", name: "move" };

export class MoveActionService extends BaseActionService<MoveActionInput, MoveActionPlan, MoveActionResult, MoveActionOutput> {
  constructor(
    private definitionService: DefinitionService,
    private objectService: ObjectService,
  ) {
    super();
  }

  plan(input: MoveActionInput): MoveActionPlan | undefined {
    const { definition, game, unit, target } = input;
    if (unit.identifier.gameId !== game.identifier.id || !isInGame(game.identifier.id, game.mapId, target.identifier)) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(Scope.Transport, game.identifier.id).values()];
    if (isLoaded(transports, unit.identifier.id)) {
      return undefined;
    }

    const movement = this.objectService.load<MovementObject>(Scope.Movement, { id: unit.movementId, gameId: game.identifier.id, unitId: unit.identifier.id });
    if (!movement) {
      return undefined;
    }
    
    const movementDefinition = this.definitionService.get<MovementDefinition>(movement.definition);
    if (!movementDefinition) {
      return undefined;
    }

    const others = this.getOthersFromGame(game.identifier.id, unit.identifier.id);
    const other = getUnitAtPosition(others, target.position);
    if (!canMove(unit, target, movement, movementDefinition, other)) {
      return undefined;
    }

    return { definition, unit, target, movement, other, cost: getMoveCost(movementDefinition, target) ?? 1 };
  }

  private getOthersFromGame(gameId: string, unitId: string): UnitObject[] {
    return [...this.objectService.loadAllFromGame<UnitObject>(Scope.Unit, gameId).values()].filter(({ identifier }) => identifier.id !== unitId);
  }

  preview({ unit, target, movement, other, cost }: MoveActionPlan): MoveActionResult {
    if (other && other.playerId !== unit.playerId) {
      return { unit, movement, interrupted: true };
    }
    return { unit: { ...unit, position: { ...target.position } }, movement: { ...movement, fuel: movement.fuel - cost }, interrupted: false };
  }

  commit({ unit, movement, interrupted }: MoveActionResult): MoveActionOutput {
    this.objectService.save<MovementObject>(Scope.Movement, movement);
    this.objectService.save<UnitObject>(Scope.Unit, unit);
    return { definition: MOVE_ACTION, unit, movement, interrupted };
  }
};
