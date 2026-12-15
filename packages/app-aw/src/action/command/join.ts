import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type AttackDefinition,
  type AttackObject,
  type JoinActionInput,
  type JoinActionPlan,
  type JoinActionResult,
  type MoveObject,
  type PlayerObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";
import { deleteUnit } from "../../common/deleters";
import { isTransported, isPlayerTurn } from "../../common/validators";

export const JOIN_ACTION = "join";

const UNIT_HEALTH_MAX = 100;

export class JoinActionHandlerImpl implements ActionHandler<JoinActionInput, JoinActionPlan, JoinActionResult> {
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
    deleteUnit(this.objectService, unit);
    this.objectService.save<UnitObject>(AppScope.Unit, target);
    this.objectService.save<MoveObject>(AppScope.Move, move);
    for (const attack of attacks) {
      this.objectService.save<AttackObject>(AppScope.Attack, attack);
    }
    return true;
  }
};
