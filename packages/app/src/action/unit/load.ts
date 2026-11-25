import {
  BaseActionService,
  type DefinitionService,
  type LoadActionInput,
  type LoadActionOutput,
  type LoadActionPlan,
  type LoadActionResult,
  type ObjectService,
  Scope,
  type TransportDefinition,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api";
import { canLoad, isLoaded } from "../../common";

export const LOAD_ACTION = { scope: "action", name: "load" };
export const OFF_MAP_POSITION = { x: -1, y: -1 };

/**
 * Loads a unit into the ally transporter on its square, adding the unit to the units the transporter's transport holds and
 * taking it off the map, to the off-map position, which no square of a map has. The multi-move service plans a load for a
 * path that ends on another unit, handing over the unit as it stands at the end of the path.
 *
 * Only a transporter whose definition names a transport definition and that holds a transport can load, only the units that
 * definition allows, up to the most it holds, and neither unit may already be loaded. The units the loaded unit holds stay
 * in its transport, already off the map, and the transporter itself is left as it was.
 */
export class LoadActionService extends BaseActionService<LoadActionInput, LoadActionPlan, LoadActionResult, LoadActionOutput> {
  constructor(
    private definitionService: DefinitionService,
    private objectService: ObjectService,
  ) {
    super();
  }

  plan(input: LoadActionInput): LoadActionPlan | undefined {
    const { definition, game, unit, target } = input;
    if (unit.identifier.gameId !== game.identifier.id || target.identifier.gameId !== game.identifier.id) {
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

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(Scope.Transport, game.identifier.id).values()];
    if (isLoaded(transports, unit.identifier.id) || isLoaded(transports, target.identifier.id)) {
      return undefined;
    }

    const transport = target.transportId && this.objectService.load<TransportObject>(Scope.Transport, { id: target.transportId, gameId: game.identifier.id, unitId: target.identifier.id });
    if (!transport) {
      return undefined;
    }

    if (!canLoad(unit, target, transport, transportDefinition)) {
      return undefined;
    }

    return { definition, unit, target, transport };
  }

  preview({ unit, target, transport }: LoadActionPlan): LoadActionResult {
    return {
      unit: { ...unit, position: { ...OFF_MAP_POSITION } },
      target,
      transport: { ...transport, unitIds: [...transport.unitIds, unit.identifier.id] },
    };
  }

  commit({ unit, target, transport }: LoadActionResult): LoadActionOutput {
    this.objectService.save<UnitObject>(Scope.Unit, unit);
    this.objectService.save<TransportObject>(Scope.Transport, transport);
    return { definition: LOAD_ACTION, unit, target, transport };
  }
};
