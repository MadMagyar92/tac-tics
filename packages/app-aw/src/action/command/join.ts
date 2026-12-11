import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type AttackDefinition,
  type AttackObject,
  type CaptureObject,
  type JoinActionInput,
  type JoinActionPlan,
  type JoinActionResult,
  type MoveObject,
  type PlayerObject,
  type SupplyObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";
import { isTransported, isPlayerTurn } from "../../common/validators";

export const JOIN_ACTION = "join";

const UNIT_HEALTH_MAX = 100;

/**
 * Joins a unit into a damaged ally of the same kind on its square: the ally's health, its fuel and the ammo of each of its attacks become the sum of both units',
 * never past full, and the unit is deleted, along with its move, its attacks, its supply and its empty transport. The route of the join plans the move onto the
 * ally first, then finds the ally on the square the move leaves the unit on, and plans the join on the unit and its move as the move leaves them, so the fuel the
 * path spent is not joined.
 *
 * Neither unit may be transported by a transporter or hold units in its transport, only the player whose turn it is can join, and a unit that has acted cannot.
 * The ally is marked as acted, whether or not it had acted, so it can neither move nor act until its player's next turn, and keeps its capture of the outpost under it.
 */
export class JoinActionHandler implements ActionHandler<JoinActionInput, JoinActionPlan, JoinActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return JOIN_ACTION;
  }

  plan(input: JoinActionInput): JoinActionPlan | undefined {
    const { game, unit, move, target } = input;
    if (unit.identifier.gameId !== game.identifier.id || target.identifier.gameId !== game.identifier.id) {
      return undefined;
    }

    if (!this.canJoin(unit, target)) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    if (!isPlayerTurn(players, unit.playerId, game.playerTurn)) {
      return undefined;
    }

    const transports = [...this.objectService.loadAllFromGame<TransportObject>(AppScope.Transport, game.identifier.id).values()];
    if (isTransported(transports, unit.identifier.id) || isTransported(transports, target.identifier.id)) {
      return undefined;
    }

    if (this.isTransporting(transports, unit.identifier.id) || this.isTransporting(transports, target.identifier.id)) {
      return undefined;
    }

    const definition = this.definitionService.get<UnitDefinition>(target.definition);
    const targetMove = this.objectService.load<MoveObject>(AppScope.Move, { id: target.moveId, gameId: game.identifier.id, unitId: target.identifier.id });
    if (!definition || !targetMove) {
      return undefined;
    }

    const attacks = this.loadAttacksFromUnit(target.identifier, target.attackIds);
    const ammos = this.getAmmosFromAttacks(attacks, this.loadAttacksFromUnit(unit.identifier, unit.attackIds));
    if (!ammos) {
      return undefined;
    }

    return {
      name: JOIN_ACTION,
      unit,
      target,
      move: targetMove,
      attacks,
      health: Math.min(UNIT_HEALTH_MAX, unit.health + target.health),
      fuel: Math.min(definition.fuelMax, targetMove.fuel + move.fuel),
      ammos,
    };
  }

  private canJoin(unit: UnitObject, target: UnitObject): boolean {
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
    if (!sameKey(unit.definition, target.definition)) {
      return false;
    }
    if (target.health >= UNIT_HEALTH_MAX) {
      return false;
    }
    return true;
  }

  private isTransporting(transports: TransportObject[], unitId: string): boolean {
    return transports.some(({ identifier, unitIds }) => identifier.unitId === unitId && unitIds.length > 0);
  }

  private loadAttacksFromUnit(identifier: UnitObject["identifier"], attackIds: string[]): AttackObject[] {
    return attackIds.flatMap((id) => {
      const attack = this.objectService.load<AttackObject>(AppScope.Attack, { id, gameId: identifier.gameId, unitId: identifier.id });
      return attack ? [attack] : [];
    });
  }

  private getAmmosFromAttacks(attacks: AttackObject[], others: AttackObject[]): number[] | undefined {
    const ammos: number[] = [];
    for (const attack of attacks) {
      const definition = this.definitionService.get<AttackDefinition>(attack.definition);
      if (!definition) {
        return undefined;
      }
      const other = others.find((joined) => sameKey(joined.definition, attack.definition));
      ammos.push(Math.min(definition.ammoMax, attack.ammo + (other?.ammo ?? 0)));
    }
    return ammos;
  }

  preview({ unit, target, move, attacks, health, fuel, ammos }: JoinActionPlan): JoinActionResult {
    return {
      name: JOIN_ACTION,
      unit,
      target: { ...target, health, acted: true },
      move: { ...move, fuel },
      attacks: attacks.map((attack, index) => ({ ...attack, ammo: ammos[index] })),
    };
  }

  commit({ unit, target, move, attacks }: JoinActionResult): boolean {
    this.deleteUnit(unit);
    this.objectService.save<UnitObject>(AppScope.Unit, target);
    this.objectService.save<MoveObject>(AppScope.Move, move);
    for (const attack of attacks) {
      this.objectService.save<AttackObject>(AppScope.Attack, attack);
    }
    return true;
  }

  private deleteUnit(unit: UnitObject): void {
    const { id: unitId, gameId } = unit.identifier;
    this.objectService.delete<UnitObject>(AppScope.Unit, unit.identifier);
    this.objectService.delete<MoveObject>(AppScope.Move, { id: unit.moveId, gameId, unitId });
    for (const id of unit.attackIds) {
      this.objectService.delete<AttackObject>(AppScope.Attack, { id, gameId, unitId });
    }
    if (unit.captureId) {
      this.objectService.delete<CaptureObject>(AppScope.Capture, { id: unit.captureId, gameId, unitId });
    }
    if (unit.supplyId) {
      this.objectService.delete<SupplyObject>(AppScope.Supply, { id: unit.supplyId, gameId, unitId });
    }
    if (unit.transportId) {
      this.objectService.delete<TransportObject>(AppScope.Transport, { id: unit.transportId, gameId, unitId });
    }
  }
};
