import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type MoveDefinition,
  type MoveObject,
  type OutpostObject,
  type PlayerObject,
  type TerrainObject,
  type TransportActionInput,
  type TransportActionPlan,
  type TransportActionResult,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { getMoveCost, getUnitAtPosition } from "../../common/getters";
import { inMoveRange, isTransported, isPlayerTurn, sameGame } from "../../common/validators";

export const TRANSPORT_ACTION = "transport";

export class TransportActionHandlerImpl implements ActionHandler<TransportActionInput, TransportActionPlan, TransportActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return TRANSPORT_ACTION;
  }

  plan(input: TransportActionInput): TransportActionPlan | undefined {
    const { game, unit, target, terrain } = input;
    if (unit.identifier.gameId !== game.identifier.id || target.identifier.gameId !== game.identifier.id) {
      return undefined;
    }
    
    if (!sameGame(game, terrain)) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    if (!isPlayerTurn(players, unit.playerId, game.playerTurn)) {
      return undefined;
    }

    const unitDefinition = this.definitionService.get<UnitDefinition>(unit.definition);
    if (!unitDefinition?.transport) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id)) {
      return undefined;
    }

    const transport = unit.transportId && this.objectService.load<TransportObject>(AppScope.Transport, { id: unit.transportId, gameId: game.identifier.id, unitId: unit.identifier.id });
    if (!transport || !transport.unitIds.includes(target.identifier.id)) {
      return undefined;
    }

    const move = this.objectService.load<MoveObject>(AppScope.Move, { id: target.moveId, gameId: game.identifier.id, unitId: target.identifier.id });
    if (!move) {
      return undefined;
    }

    const moveDefinition = this.definitionService.get<MoveDefinition>(move.definition);
    if (!moveDefinition) {
      return undefined;
    }

    const others = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ identifier }) => identifier.id !== unit.identifier.id);
    if (!this.canTransport(unit, terrain, moveDefinition, getUnitAtPosition(others, terrain.position) !== undefined)) {
      return undefined;
    }

    return { name: TRANSPORT_ACTION, unit, target, terrain, transport };
  }

  private canTransport(unit: UnitObject, target: TerrainObject | OutpostObject, definition: MoveDefinition, occupied: boolean): boolean {
    if (unit.acted) {
      return false;
    }
    if (!inMoveRange(unit, target)) {
      return false;
    }
    if (getMoveCost(definition, target) === undefined) {
      return false;
    }
    if (occupied) {
      return false;
    }
    return true;
  }

  preview({ unit, target, terrain, transport }: TransportActionPlan): TransportActionResult {
    return {
      name: TRANSPORT_ACTION,
      unit: { ...unit, acted: true },
      target: { ...target, position: { ...terrain.position }, moved: true, acted: true },
      transport: { ...transport, unitIds: transport.unitIds.filter((id) => id !== target.identifier.id) },
    };
  }

  commit({ unit, target, transport }: TransportActionResult): boolean {
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    this.objectService.save<UnitObject>(AppScope.Unit, target);
    this.objectService.save<TransportObject>(AppScope.Transport, transport);
    return true;
  }
};
