import type { DefinitionService, ObjectService, ActionHandler } from "@tac-tics/api";
import {
  AppScope,
  type MoveDefinition,
  type MoveObject,
  type PlayerObject,
  type SpendFuelActionInput,
  type SpendFuelActionPlan,
  type SpendFuelActionResult,
  type StealthDefinition,
  type StealthObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { deleteUnit } from "../../common/deleters";
import { isTransported } from "../../common/validators";

export const SPEND_FUEL_ACTION = "spend-fuel";

export class SpendFuelActionHandlerImpl implements ActionHandler<SpendFuelActionInput, SpendFuelActionPlan, SpendFuelActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return SPEND_FUEL_ACTION;
  }

  plan(input: SpendFuelActionInput): SpendFuelActionPlan | undefined {
    const { game } = input;
    const player = this.getPlayerFromGame(game.identifier.id, game.playerTurn);
    if (!player) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(
      ({ identifier, playerId }) => playerId === player.identifier.id && !isTransported(transports, identifier.id),
    );
    const plan: SpendFuelActionPlan = { name: SPEND_FUEL_ACTION, moves: [], fuels: [], destroyed: [] };
    for (const unit of units) {
      const fuelDaily = this.getFuelDailyFromUnit(unit);
      const move = this.objectService.load<MoveObject>(AppScope.Move, { id: unit.moveId, gameId: unit.identifier.gameId, unitId: unit.identifier.id });
      if (!move || fuelDaily <= 0) {
        continue;
      }
      const fuel = Math.max(0, move.fuel - fuelDaily);
      plan.moves.push(move);
      plan.fuels.push(fuel);
      if (fuel === 0 && this.isDestroyedWithoutFuel(move)) {
        plan.destroyed.push(unit);
      }
    }
    return plan;
  }

  private getPlayerFromGame(gameId: string, playerTurn: number): PlayerObject | undefined {
    return [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, gameId).values()].find(({ order }) => order === playerTurn);
  }

  private getFuelDailyFromUnit(unit: UnitObject): number {
    const { id: unitId, gameId } = unit.identifier;
    const stealth = unit.stealthId ? this.objectService.load<StealthObject>(AppScope.Stealth, { id: unit.stealthId, gameId, unitId }) : undefined;
    const stealthDefinition = stealth && this.definitionService.get<StealthDefinition>(stealth.definition);
    return stealthDefinition ? stealthDefinition.cost : (this.definitionService.get<UnitDefinition>(unit.definition)?.fuelDaily ?? 0);
  }

  private isDestroyedWithoutFuel(move: MoveObject): boolean {
    return this.definitionService.get<MoveDefinition>(move.definition)?.destroyedWithoutFuel ?? false;
  }

  preview({ moves, fuels, destroyed }: SpendFuelActionPlan): SpendFuelActionResult {
    return { name: SPEND_FUEL_ACTION, moves: moves.map((move, index) => ({ ...move, fuel: fuels[index] })), destroyed };
  }

  commit({ moves, destroyed }: SpendFuelActionResult): boolean {
    for (const move of moves) {
      this.objectService.save<MoveObject>(AppScope.Move, move);
    }
    for (const unit of destroyed) {
      deleteUnit(this.objectService, unit);
    }
    return true;
  }
};
