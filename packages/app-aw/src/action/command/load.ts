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

/**
 * Loads a unit into the ally transporter on its square, adding the unit to the units the transporter's transport holds and
 * taking it off the map, to the off-map position, which no square of a map has, as acted, since loading ends its turn. The route of the load plans the
 * move onto the transporter first, then finds the transporter on the square the move leaves the unit on, and plans the load, before either is saved.
 *
 * Only a transporter whose definition names a transport definition and that holds a transport can load a unit, only the units that
 * definition allows, up to the most it holds, neither unit may already be transported, only the player whose turn it is can load, and a unit that has
 * acted cannot. The units the transported unit holds stay in its transport, already off the map, and the transporter itself is left as it was.
 */
export class LoadActionHandler implements ActionHandler<LoadActionInput, LoadActionPlan, LoadActionResult> {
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
