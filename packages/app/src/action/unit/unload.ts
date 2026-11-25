import {
  BaseActionService,
  type DefinitionService,
  type MovementDefinition,
  type MovementObject,
  type ObjectService,
  Scope,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
  type UnloadActionInput,
  type UnloadActionOutput,
  type UnloadActionPlan,
  type UnloadActionResult,
} from "@tac-tics/api";
import { canUnload, getUnitAtPosition, isInGame, isLoaded } from "../../common";

export const UNLOAD_ACTION = { scope: "action", name: "unload" };

export class UnloadActionService extends BaseActionService<UnloadActionInput, UnloadActionPlan, UnloadActionResult, UnloadActionOutput> {
  constructor(
    private definitionService: DefinitionService,
    private objectService: ObjectService,
  ) {
    super();
  }

  plan(input: UnloadActionInput): UnloadActionPlan | undefined {
    const { definition, game, unit, target, terrain } = input;
    if (unit.identifier.gameId !== game.identifier.id || target.identifier.gameId !== game.identifier.id || !isInGame(game.identifier.id, game.mapId, terrain.identifier)) {
      return undefined;
    }

    const unitDefinition = this.definitionService.get<UnitDefinition>(unit.definition);
    if (!unitDefinition?.transport) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(Scope.Transport, game.identifier.id).values()];
    if (isLoaded(transports, unit.identifier.id)) {
      return undefined;
    }

    const transport = unit.transportId && this.objectService.load<TransportObject>(Scope.Transport, { id: unit.transportId, gameId: game.identifier.id, unitId: unit.identifier.id });
    if (!transport || !transport.unitIds.includes(target.identifier.id)) {
      return undefined;
    }

    const movement = this.objectService.load<MovementObject>(Scope.Movement, { id: target.movementId, gameId: game.identifier.id, unitId: target.identifier.id });
    if (!movement) {
      return undefined;
    }

    const movementDefinition = this.definitionService.get<MovementDefinition>(movement.definition);
    if (!movementDefinition) {
      return undefined;
    }

    const other = getUnitAtPosition([...this.objectService.loadAllFromGame<UnitObject>(Scope.Unit, game.identifier.id).values()], terrain.position);
    if (!canUnload(unit, terrain, movementDefinition, other !== undefined)) {
      return undefined;
    }

    return { definition, unit, target, terrain, transport };
  }

  preview({ unit, target, terrain, transport }: UnloadActionPlan): UnloadActionResult {
    return {
      unit: { ...unit, acted: true },
      target: { ...target, position: { ...terrain.position }, moved: true, acted: true },
      transport: { ...transport, unitIds: transport.unitIds.filter((id) => id !== target.identifier.id) },
    };
  }

  commit({ unit, target, transport }: UnloadActionResult): UnloadActionOutput {
    this.objectService.save<UnitObject>(Scope.Unit, unit);
    this.objectService.save<UnitObject>(Scope.Unit, target);
    this.objectService.save<TransportObject>(Scope.Transport, transport);
    return { definition: UNLOAD_ACTION, unit, target, transport };
  }
};
