import type { ActionHandler, DefinitionKey, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type GameReferenceId,
  type PlayerObject,
  type StealthActionInput,
  type StealthActionPlan,
  type StealthActionResult,
  type StealthDefinition,
  type StealthObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { fillNewStealth, generateStealthId } from "../../common/fillers";
import { isPlayerTurn, isTransported } from "../../common/validators";

export const STEALTH_ACTION = "stealth";

export class StealthActionHandlerImpl implements ActionHandler<StealthActionInput, StealthActionPlan, StealthActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return STEALTH_ACTION;
  }

  plan(input: StealthActionInput): StealthActionPlan | undefined {
    const { game, unit } = input;
    if (unit.identifier.gameId !== game.identifier.id || unit.acted) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    if (!isPlayerTurn(players, unit.playerId, game.playerTurn)) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id)) {
      return undefined;
    }

    const stealth = unit.stealthId
      ? this.objectService.load<StealthObject>(AppScope.Stealth, { id: unit.stealthId, gameId: game.identifier.id, unitId: unit.identifier.id })
      : this.createStealth(unit.identifier, unit.definition);
    return stealth && { name: STEALTH_ACTION, unit, stealth };
  }

  private createStealth(identifier: GameReferenceId, definition: DefinitionKey): StealthObject | undefined {
    const key = this.definitionService.get<UnitDefinition>(definition)?.stealth;
    return key && this.definitionService.get<StealthDefinition>(key) ? fillNewStealth(identifier.gameId, identifier.id, generateStealthId([]), key) : undefined;
  }

  preview({ unit, stealth }: StealthActionPlan): StealthActionResult {
    return { name: STEALTH_ACTION, unit: { ...unit, acted: true, stealthId: unit.stealthId ? undefined : stealth.identifier.id }, stealth };
  }

  commit({ unit, stealth }: StealthActionResult): boolean {
    if (unit.stealthId) {
      this.objectService.save<StealthObject>(AppScope.Stealth, stealth);
    } else {
      this.objectService.delete<StealthObject>(AppScope.Stealth, stealth.identifier);
    }
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    return true;
  }
};
