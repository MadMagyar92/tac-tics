import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type AttackDefinition,
  type AttackObject,
  type DeployDefinition,
  type DeployObject,
  type GameReferenceId,
  type MoveObject,
  type OutpostObject,
  type PlayerObject,
  type RepairAllActionInput,
  type RepairAllActionPlan,
  type RepairAllActionResult,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";

export const REPAIR_ALL_ACTION = "repair-all";

const REPAIR_HEALTH = 10;

const REPAIR_STEPS = 2;

const UNIT_HEALTH_MAX = 100;

/**
 * Repairs and supplies the units of the player whose order the game has the turn of, right after their funds are added: each of their units on an outpost
 * they hold whose deploy definition allows the unit's kind, such as a fighter on an airport. The supply of all their units follows it, for the units beside
 * each of their units that has a supply, such as an APC.
 *
 * A repair heals up to 20 health, never past full, for a tenth of the unit's cost for each 10 health or part of it, or heals 10 when the player can only
 * pay for that, in the order the units are held. Supplying fills up fuel and ammo for free, and an outpost that deploys no units, such as a city or a
 * headquarters, neither repairs nor supplies.
 */
export class RepairAllActionHandler implements ActionHandler<RepairAllActionInput, RepairAllActionPlan, RepairAllActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return REPAIR_ALL_ACTION;
  }

  plan(input: RepairAllActionInput): RepairAllActionPlan | undefined {
    const { game } = input;
    const player = this.getPlayerFromGame(game.identifier.id, game.playerTurn);
    if (!player) {
      return undefined;
    }

    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ playerId }) => playerId === player.identifier.id);
    const outposts = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values()];
    const repairs = this.getRepairsFromUnits(units, outposts);
    return { name: REPAIR_ALL_ACTION, player, ...repairs, ...this.getSuppliesFromUnits(repairs.repairs) };
  }

  private getPlayerFromGame(gameId: string, playerTurn: number): PlayerObject | undefined {
    return [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, gameId).values()].find(({ order }) => order === playerTurn);
  }

  private getRepairsFromUnits(units: UnitObject[], outposts: OutpostObject[]): Pick<RepairAllActionPlan, "repairs" | "costs"> {
    const repairs: Pick<RepairAllActionPlan, "repairs" | "costs"> = { repairs: [], costs: [] };
    for (const unit of units) {
      const unitDefinition = this.definitionService.get<UnitDefinition>(unit.definition);
      const outpost = outposts.find(({ playerId, position }) => playerId === unit.playerId && samePosition(position, unit.position));
      const deployDefinition = outpost && this.getDeployDefinitionFromOutpost(outpost.identifier, outpost.deployId);
      if (unitDefinition && deployDefinition?.allowed.some(({ unit: deployed }) => sameKey(deployed, unit.definition))) {
        repairs.repairs.push(unit);
        repairs.costs.push(Math.ceil((unitDefinition.fundsCost * REPAIR_HEALTH) / UNIT_HEALTH_MAX));
      }
    }
    return repairs;
  }

  private getDeployDefinitionFromOutpost(identifier: GameReferenceId, deployId: string | undefined): DeployDefinition | undefined {
    const deploy = deployId && this.objectService.load<DeployObject>(AppScope.Deploy, { id: deployId, gameId: identifier.gameId, outpostId: identifier.id });
    return deploy ? this.definitionService.get<DeployDefinition>(deploy.definition) : undefined;
  }

  private getSuppliesFromUnits(units: UnitObject[]): Pick<RepairAllActionPlan, "moves" | "fuels" | "attacks" | "ammos"> {
    const supplies: Pick<RepairAllActionPlan, "moves" | "fuels" | "attacks" | "ammos"> = { moves: [], fuels: [], attacks: [], ammos: [] };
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

  preview({ player, repairs, costs, moves, fuels, attacks, ammos }: RepairAllActionPlan): RepairAllActionResult {
    const units: UnitObject[] = [];
    let funds = player.funds;
    for (const [index, unit] of repairs.entries()) {
      const repair = this.getRepairFromFunds(unit.health, costs[index], funds);
      units.push({ ...unit, health: unit.health + repair.health });
      funds -= repair.cost;
    }
    return {
      name: REPAIR_ALL_ACTION,
      player: { ...player, funds },
      units,
      moves: moves.map((move, index) => ({ ...move, fuel: fuels[index] })),
      attacks: attacks.map((attack, index) => ({ ...attack, ammo: ammos[index] })),
    };
  }

  private getRepairFromFunds(health: number, cost: number, funds: number): { health: number; cost: number } {
    for (let steps = REPAIR_STEPS; steps > 0; steps--) {
      const healed = Math.min(steps * REPAIR_HEALTH, UNIT_HEALTH_MAX - health);
      const price = Math.ceil(healed / REPAIR_HEALTH) * cost;
      if (price <= funds) {
        return { health: healed, cost: price };
      }
    }
    return { health: 0, cost: 0 };
  }

  commit({ player, units, moves, attacks }: RepairAllActionResult): boolean {
    this.objectService.save<PlayerObject>(AppScope.Player, player);
    for (const unit of units) {
      this.objectService.save<UnitObject>(AppScope.Unit, unit);
    }
    for (const move of moves) {
      this.objectService.save<MoveObject>(AppScope.Move, move);
    }
    for (const attack of attacks) {
      this.objectService.save<AttackObject>(AppScope.Attack, attack);
    }
    return true;
  }
};
