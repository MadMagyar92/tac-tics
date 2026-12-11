import type { ActionHandler, DefinitionService, ObjectService, Position } from "@tac-tics/api";
import {
  AppScope,
  type AttackDefinition,
  type AttackObject,
  type MoveObject,
  type PlayerObject,
  type SupplyActionInput,
  type SupplyActionPlan,
  type SupplyActionResult,
  type SupplyDefinition,
  type SupplyObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey } from "@tac-tics/app";
import { isTransported, isPlayerTurn } from "../../common/validators";

export const SUPPLY_ACTION = "supply";

/**
 * Supplies the units next to a unit that has a supply, as the unit's action: each other unit of the same player on a square beside it, of a kind its supply definition
 * allows, has the fuel of its move and the ammo of its attacks filled up to what their definitions hold, and the unit is marked as acted. The unit may be given where a
 * move not yet saved leaves it, so it is told apart from the others by its id, not by its square.
 *
 * Only the player whose turn it is can supply, and a unit that has acted cannot, but one that has moved can, so the units it moves next to can act with full fuel and ammo.
 * The supply of all units that follows the repair of all units plans and previews a supply for each unit that can supply, but only takes its moves and attacks, so it is not
 * the unit's action. A unit transported by a transporter supplies nothing, supplying repairs nothing, and a supply with no unit beside it cannot be carried out.
 */
export class SupplyActionHandler implements ActionHandler<SupplyActionInput, SupplyActionPlan, SupplyActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return SUPPLY_ACTION;
  }

  plan(input: SupplyActionInput): SupplyActionPlan | undefined {
    const { game, unit } = input;
    if (unit.identifier.gameId !== game.identifier.id || !unit.supplyId || unit.acted) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    if (!isPlayerTurn(players, unit.playerId, game.playerTurn)) {
      return undefined;
    }

    const supply = this.objectService.load<SupplyObject>(AppScope.Supply, { id: unit.supplyId, gameId: game.identifier.id, unitId: unit.identifier.id });
    const supplyDefinition = supply && this.definitionService.get<SupplyDefinition>(supply.definition);
    if (!supply || !supplyDefinition) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id)) {
      return undefined;
    }

    const targets = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(
      (other) =>
        other.identifier.id !== unit.identifier.id &&
        other.playerId === unit.playerId &&
        this.isNextTo(other.position, unit.position) &&
        supplyDefinition.allowed.some(({ unit: allowed }) => sameKey(allowed, other.definition)),
    );
    if (targets.length === 0) {
      return undefined;
    }

    return { name: SUPPLY_ACTION, unit, supply, targets, ...this.getSuppliesFromUnits(targets) };
  }

  private isNextTo(a: Position, b: Position): boolean {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  }

  private getSuppliesFromUnits(units: UnitObject[]): Pick<SupplyActionPlan, "moves" | "fuels" | "attacks" | "ammos"> {
    const supplies: Pick<SupplyActionPlan, "moves" | "fuels" | "attacks" | "ammos"> = { moves: [], fuels: [], attacks: [], ammos: [] };
    for (const { identifier, definition, moveId, attackIds } of units) {
      const unitDefinition = this.definitionService.get<UnitDefinition>(definition);
      const move = this.objectService.load<MoveObject>(AppScope.Move, { id: moveId, gameId: identifier.gameId, unitId: identifier.id });
      if (unitDefinition && move) {
        supplies.moves.push(move);
        supplies.fuels.push(unitDefinition.fuelMax);
      }
      for (const id of attackIds) {
        const attack = this.objectService.load<AttackObject>(AppScope.Attack, { id, gameId: identifier.gameId, unitId: identifier.id });
        const attackDefinition = attack && this.definitionService.get<AttackDefinition>(attack.definition);
        if (attack && attackDefinition) {
          supplies.attacks.push(attack);
          supplies.ammos.push(attackDefinition.ammoMax);
        }
      }
    }
    return supplies;
  }

  preview({ unit, moves, fuels, attacks, ammos }: SupplyActionPlan): SupplyActionResult {
    return {
      name: SUPPLY_ACTION,
      unit: { ...unit, acted: true },
      moves: moves.map((move, index) => ({ ...move, fuel: fuels[index] })),
      attacks: attacks.map((attack, index) => ({ ...attack, ammo: ammos[index] })),
    };
  }

  commit({ unit, moves, attacks }: SupplyActionResult): boolean {
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    for (const move of moves) {
      this.objectService.save<MoveObject>(AppScope.Move, move);
    }
    for (const attack of attacks) {
      this.objectService.save<AttackObject>(AppScope.Attack, attack);
    }
    return true;
  }
};
