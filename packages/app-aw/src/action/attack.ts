import type { DefinitionService, ObjectService, Position } from "@tac-tics/api";
import {
  AppScope,
  type AttackActionInput,
  type AttackActionPlan,
  type AttackActionResult,
  type AttackDefinition,
  type AttackObject,
  type CaptureObject,
  type MoveObject,
  type OutpostDefinition,
  type OutpostObject,
  type SupplyObject,
  type TerrainDefinition,
  type TerrainObject,
  type TransportObject,
  type UnitObject,
} from "@tac-tics/api-aw";
import { BaseActionHandler, sameKey, samePosition } from "@tac-tics/app";
import { isLoaded } from "../common/validators";

export const ATTACK_ACTION = "attack";

/**
 * Attacks an enemy unit with the first attack of the unit that can damage it, reaches it and has a round left. Neither unit may be transported
 * by a transporter, a unit that has acted cannot attack again, and an attack that reaches beyond 1 cannot fire once its unit has moved.
 *
 * The target loses the damage of the attack, scaled by the attacker's health, less a tenth for each defense star of the square under the target, scaled by
 * the target's health, and rounded down. A target left with no health is destroyed, along with its move, its attacks, its capture, its supply, its transport
 * and the units it transports, so a capture it was making starts over.
 */
export class AttackActionHandler extends BaseActionHandler<AttackActionInput, AttackActionPlan, AttackActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {
    super(ATTACK_ACTION);
  }

  plan(input: AttackActionInput): AttackActionPlan | undefined {
    const { game, unit, target } = input;
    if (unit.identifier.gameId !== game.identifier.id || target.identifier.gameId !== game.identifier.id) {
      return undefined;
    }

    if (unit.playerId === target.playerId) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isLoaded(transports, unit.identifier.id) || isLoaded(transports, target.identifier.id)) {
      return undefined;
    }

    for (const id of unit.attackIds) {
      const attack = this.objectService.load<AttackObject>(AppScope.Attack, { id, gameId: game.identifier.id, unitId: unit.identifier.id });
      if (!attack) {
        return undefined;
      }
      const attackDefinition = this.definitionService.get<AttackDefinition>(attack.definition);
      if (!attackDefinition) {
        return undefined;
      }

      if (this.canAttack(unit, target, attack, attackDefinition)) {
        const defense = this.getDefenseAtPosition(game.identifier.id, game.mapId, target.position);
        return { name: ATTACK_ACTION, unit, target, attack, damage: this.getDamageFromDefense(this.getAttackDamage(attackDefinition, target) ?? 0, unit.health, target.health, defense) };
      }
    }
    return undefined;
  }

  private canAttack(unit: UnitObject, target: UnitObject, attack: AttackObject, definition: AttackDefinition): boolean {
    const damage = this.getAttackDamage(definition, target);
    if (unit.acted) {
      return false;
    }
    if (unit.moved && definition.rangeMax > 1) {
      return false;
    }
    if (damage === undefined || damage <= 0) {
      return false;
    }
    if (!this.inAttackRange(unit, target, definition)) {
      return false;
    }
    if (attack.ammo < 1) {
      return false;
    }
    return true;
  }

  private getAttackDamage(definition: AttackDefinition, target: UnitObject): number | undefined {
    return definition.damage.find(({ unit: victim }) => sameKey(victim, target.definition))?.damage;
  }

  private inAttackRange(unit: UnitObject, target: UnitObject, definition: AttackDefinition): boolean {
    const distance = Math.abs(unit.position.x - target.position.x) + Math.abs(unit.position.y - target.position.y);
    return distance >= definition.rangeMin && distance <= definition.rangeMax;
  }

  private getDefenseAtPosition(gameId: string, mapId: string, position: Position): number {
    const outpost = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, gameId).values()].find((square) => samePosition(square.position, position));
    const square = outpost ?? [...this.objectService.loadAll<TerrainObject>(AppScope.Terrain).values()].find((terrain) => terrain.identifier.mapId === mapId && samePosition(terrain.position, position));
    return (square && this.definitionService.get<TerrainDefinition | OutpostDefinition>(square.definition)?.defense) ?? 0;
  }

  private getDamageFromDefense(damage: number, attackerHealth: number, defenderHealth: number, defense: number): number {
    return Math.floor((damage * attackerHealth * (1000 - defense * defenderHealth)) / 100000);
  }

  preview({ unit, target, attack, damage }: AttackActionPlan): AttackActionResult {
    return {
      name: ATTACK_ACTION,
      unit: { ...unit, acted: true },
      target: { ...target, health: target.health - damage },
      attack: { ...attack, ammo: attack.ammo - 1 },
    };
  }

  commit({ unit, target, attack }: AttackActionResult): boolean {
    this.objectService.save<AttackObject>(AppScope.Attack, attack);
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    if (target.health <= 0) {
      this._delete(target);
    } else {
      this.objectService.save<UnitObject>(AppScope.Unit, target);
    }
    return true;
  }

  private _delete(unit: UnitObject): void {
    this.objectService.delete<UnitObject>(AppScope.Unit, unit.identifier);
    this.objectService.delete<MoveObject>(AppScope.Move, { id: unit.moveId, gameId: unit.identifier.gameId, unitId: unit.identifier.id });
    for (const id of unit.attackIds) {
      this.objectService.delete<AttackObject>(AppScope.Attack, { id, gameId: unit.identifier.gameId, unitId: unit.identifier.id });
    }
    if (unit.captureId) {
      this.objectService.delete<CaptureObject>(AppScope.Capture, { id: unit.captureId, gameId: unit.identifier.gameId, unitId: unit.identifier.id });
    }
    if (unit.supplyId) {
      this.objectService.delete<SupplyObject>(AppScope.Supply, { id: unit.supplyId, gameId: unit.identifier.gameId, unitId: unit.identifier.id });
    }
    if (!unit.transportId) {
      return;
    }
    const transport = this.objectService.delete<TransportObject>(AppScope.Transport, { id: unit.transportId, gameId: unit.identifier.gameId, unitId: unit.identifier.id });
    for (const id of transport?.unitIds ?? []) {
      const loaded = this.objectService.load<UnitObject>(AppScope.Unit, { id, gameId: unit.identifier.gameId });
      if (loaded) {
        this._delete(loaded);
      }
    }
  }
};
