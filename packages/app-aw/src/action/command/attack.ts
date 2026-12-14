import type { ActionHandler, DefinitionKey, DefinitionService, ObjectService, Position } from "@tac-tics/api";
import {
  AppScope,
  type AttackActionInput,
  type AttackActionPlan,
  type AttackActionResult,
  type AttackDefinition,
  type AttackObject,
  type OutpostDefinition,
  type OutpostObject,
  type PlayerObject,
  type StealthDefinition,
  type StealthObject,
  type TeamObject,
  type TerrainDefinition,
  type TerrainObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";
import { deleteUnit } from "../../common/deleters";
import { getTeammateIdsFromTeams } from "../../common/getters";
import { isPlayerTurn, isTransported, isVisibleTo } from "../../common/validators";

export const ATTACK_ACTION = "attack";

/**
 * Attacks an enemy unit, of a player on another team, with the first attack of the unit that can damage it, reaches it and has a round left, from where the unit is given, which may be where a move
 * not yet saved leaves it. Neither unit may be transported by a transporter, only the player whose turn it is can attack, a unit that has acted cannot attack again,
 * and an attack that reaches beyond 1 cannot fire once its unit has moved.
 *
 * The target loses the damage of the attack, scaled by the attacker's health, less a tenth for each defense star of the square under the target, scaled by
 * the target's health, and rounded down, though a unit whose definition ignores defense, as the air units' do, gets none from any square. A target that
 * survives an attack that reaches no farther than 1 counterattacks, whether or not it has acted, with its own first attack that can damage the attacker,
 * reaches it and has a round left, and the attacker loses that damage, worked out the same way from the health the target has left. A unit left with no
 * health is destroyed, along with its move, its attacks, its capture, its supply, its transport and the units it transports, so a capture it was making
 * starts over. A unit in stealth can only be attacked, or counterattacked, by a unit its stealth definition allows, such as a cruiser or a sub for a dived sub.
 */
export class AttackActionHandler implements ActionHandler<AttackActionInput, AttackActionPlan, AttackActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return ATTACK_ACTION;
  }

  plan(input: AttackActionInput): AttackActionPlan | undefined {
    const { game, unit, target } = input;
    if (unit.identifier.gameId !== game.identifier.id || target.identifier.gameId !== game.identifier.id) {
      return undefined;
    }

    if (unit.acted) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    if (!isPlayerTurn(players, unit.playerId, game.playerTurn)) {
      return undefined;
    }

    const teammateIds = getTeammateIdsFromTeams([...this.objectService.loadAllFromGame<TeamObject>(AppScope.Team, game.identifier.id).values()], unit.playerId);
    if (teammateIds.includes(target.playerId)) {
      return undefined;
    }

    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()];
    if (!isVisibleTo(target, teammateIds, units)) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id) || isTransported(transports, target.identifier.id)) {
      return undefined;
    }

    const attack = this.getAttackFromUnit(unit, target);
    const definition = attack && this.getAttackDefinition(attack.definition);
    if (!attack || !definition) {
      return undefined;
    }

    const damage = this.getDamageFromAttack(game.mapId, definition, unit.health, target);
    const health = target.health - damage;
    const counterAttack = health > 0 && definition.rangeMax <= 1 ? this.getAttackFromUnit(target, unit) : undefined;
    const counterDefinition = counterAttack && this.getAttackDefinition(counterAttack.definition);
    const counterDamage = counterDefinition ? this.getDamageFromAttack(game.mapId, counterDefinition, health, unit) : 0;
    return { name: ATTACK_ACTION, unit, target, attack, damage, counterAttack, counterDamage };
  }

  private getAttackFromUnit(unit: UnitObject, target: UnitObject): AttackObject | undefined {
    if (!this.canTargetInStealth(unit.definition, target)) {
      return undefined;
    }
    for (const id of unit.attackIds) {
      const attack = this.objectService.load<AttackObject>(AppScope.Attack, { id, gameId: unit.identifier.gameId, unitId: unit.identifier.id });
      if (!attack) {
        return undefined;
      }
      const definition = this.getAttackDefinition(attack.definition);
      if (!definition) {
        return undefined;
      }

      if (this.canTarget(unit, target, attack, definition)) {
        return attack;
      }
    }
    return undefined;
  }

  private canTargetInStealth(key: DefinitionKey, target: UnitObject): boolean {
    if (!target.stealthId) {
      return true;
    }
    const stealth = this.objectService.load<StealthObject>(AppScope.Stealth, { id: target.stealthId, gameId: target.identifier.gameId, unitId: target.identifier.id });
    const definition = stealth && this.definitionService.get<StealthDefinition>(stealth.definition);
    return definition?.allowed.some(({ unit }) => sameKey(unit, key)) ?? false;
  }

  private getAttackDefinition(key: DefinitionKey): AttackDefinition | undefined {
    return this.definitionService.get<AttackDefinition>(key);
  }

  private canTarget(unit: UnitObject, target: UnitObject, attack: AttackObject, definition: AttackDefinition): boolean {
    if (definition.rangeMax > 1 && !this.canTargetIndirect(unit.moved, definition.rangeMax)) {
      return false;
    }
    const damage = this.getAttackDamage(definition, target);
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

  private canTargetIndirect(moved: boolean, rangeMax: number): boolean {
    return !moved && rangeMax > 1;
  }

  private getAttackDamage(definition: AttackDefinition, target: UnitObject): number | undefined {
    return definition.damage.find(({ unit: victim }) => sameKey(victim, target.definition))?.damage;
  }

  private inAttackRange(unit: UnitObject, target: UnitObject, definition: AttackDefinition): boolean {
    const distance = Math.abs(unit.position.x - target.position.x) + Math.abs(unit.position.y - target.position.y);
    return distance >= definition.rangeMin && distance <= definition.rangeMax;
  }

  private getDamageFromAttack(mapId: string, definition: AttackDefinition, health: number, target: UnitObject): number {
    const defense = this.getDefenseFromUnit(mapId, target);
    return this.getDamageFromDefense(this.getAttackDamage(definition, target) ?? 0, health, target.health, defense);
  }

  private getDefenseFromUnit(mapId: string, unit: UnitObject): number {
    if (this.definitionService.get<UnitDefinition>(unit.definition)?.ignoreDefense) {
      return 0;
    }
    return this.getDefenseAtPosition(unit.identifier.gameId, mapId, unit.position);
  }

  private getDefenseAtPosition(gameId: string, mapId: string, position: Position): number {
    const outpost = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, gameId).values()].find((square) => samePosition(square.position, position));
    const square = outpost ?? [...this.objectService.loadAll<TerrainObject>(AppScope.Terrain).values()].find((terrain) => terrain.identifier.mapId === mapId && samePosition(terrain.position, position));
    return (square && this.definitionService.get<TerrainDefinition | OutpostDefinition>(square.definition)?.defense) ?? 0;
  }

  private getDamageFromDefense(damage: number, attackerHealth: number, defenderHealth: number, defense: number): number {
    return Math.floor((damage * attackerHealth * (1000 - defense * defenderHealth)) / 100000);
  }

  preview({ unit, target, attack, damage, counterAttack, counterDamage }: AttackActionPlan): AttackActionResult {
    return {
      name: ATTACK_ACTION,
      unit: { ...unit, acted: true, health: unit.health - counterDamage },
      target: { ...target, health: target.health - damage },
      attack: { ...attack, ammo: attack.ammo - 1 },
      counterAttack: counterAttack && { ...counterAttack, ammo: counterAttack.ammo - 1 },
    };
  }

  commit({ unit, target, attack, counterAttack }: AttackActionResult): boolean {
    if (unit.health <= 0) {
      deleteUnit(this.objectService, unit);
    } else {
      this.objectService.save<AttackObject>(AppScope.Attack, attack);
      this.objectService.save<UnitObject>(AppScope.Unit, unit);
    }
    if (counterAttack) {
      this.objectService.save<AttackObject>(AppScope.Attack, counterAttack);
    }
    if (target.health <= 0) {
      deleteUnit(this.objectService, target);
    } else {
      this.objectService.save<UnitObject>(AppScope.Unit, target);
    }
    return true;
  }
};
