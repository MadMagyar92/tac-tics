import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type LoadActionInput,
  type LoadActionPlan,
  type LoadActionResult,
  type PlayerObject,
  type TransportDefinition,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";
import { isTransported, isPlayerTurn } from "../../common/validators";

export const LOAD_ACTION = "load";
export const OFF_MAP_POSITION = { x: -1, y: -1 };

export class LoadActionHandlerImpl implements ActionHandler<LoadActionInput, LoadActionPlan, LoadActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return LOAD_ACTION;
  }

  plan(input: LoadActionInput): LoadActionPlan | undefined {
    const { game, unit, target } = input;
    if (unit.identifier.gameId !== game.identifier.id || target.identifier.gameId !== game.identifier.id) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    if (!isPlayerTurn(players, unit.playerId, game.playerTurn)) {
      return undefined;
    }

    const targetDefinition = this.definitionService.get<UnitDefinition>(target.definition);
    if (!targetDefinition?.transport) {
      return undefined;
    }

    const transportDefinition = this.definitionService.get<TransportDefinition>(targetDefinition.transport);
    if (!transportDefinition) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id) || isTransported(transports, target.identifier.id)) {
      return undefined;
    }

    const transport = target.transportId && this.objectService.load<TransportObject>(AppScope.Transport, { id: target.transportId, gameId: game.identifier.id, unitId: target.identifier.id });
    if (!transport) {
      return undefined;
    }

    if (!this.canLoad(unit, target, transport, transportDefinition)) {
      return undefined;
    }

    return { name: LOAD_ACTION, unit, target, transport };
  }

  private canLoad(unit: UnitObject, target: UnitObject, transport: TransportObject, definition: TransportDefinition): boolean {
    if (unit.acted) {
      return false;
    }
    if (unit.identifier.id === target.identifier.id) {
      return false;
    }
    if (unit.playerId !== target.playerId) {
      return false;
    }
    if (!samePosition(unit.position, target.position)) {
      return false;
    }
    if (!definition.allowed.some(({ unit: key }) => sameKey(key, unit.definition))) {
      return false;
    }
    if (transport.unitIds.length >= definition.maxUnits) {
      return false;
    }
    return true;
  }

  preview({ unit, target, transport }: LoadActionPlan): LoadActionResult {
    return {
      name: LOAD_ACTION,
      unit: { ...unit, position: { ...OFF_MAP_POSITION }, acted: true },
      target,
      transport: { ...transport, unitIds: [...transport.unitIds, unit.identifier.id] },
    };
  }

  commit({ unit, transport }: LoadActionResult): boolean {
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    this.objectService.save<TransportObject>(AppScope.Transport, transport);
    return true;
  }
};
