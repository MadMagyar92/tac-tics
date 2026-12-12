import type { ActionHandler, DefinitionKey, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type AttackDefinition,
  type AttackObject,
  type DeployActionInput,
  type DeployActionPlan,
  type DeployActionResult,
  type DeployDefinition,
  type DeployObject,
  type GameDefinition,
  type GameObject,
  type MoveObject,
  type OutpostObject,
  type PlayerObject,
  type SupplyObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey } from "@tac-tics/app";
import { fillNewUnit, generateUnitId } from "../common/fillers";
import { getUnitAtPosition } from "../common/getters";

export const DEPLOY_ACTION = "deploy";

/**
 * Deploys a new unit of a definition the deploy of an outpost allows onto the outpost, for the player whose turn it is, who must hold the outpost and have the funds for
 * the unit's cost, which are taken off them, and fewer units than the units max of the game's definition. The outpost must be empty, and the unit comes with a move of
 * full fuel, an attack of full ammo for each of its attack definitions, and a transport and a supply if its definition names them.
 *
 * A unit deployed this turn is deployed as moved and acted, so it can neither move nor act until its player's next turn, when the end of the turn before it makes the
 * units of the player ready again.
 */
export class DeployActionHandler implements ActionHandler<DeployActionInput, DeployActionPlan, DeployActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return DEPLOY_ACTION;
  }

  plan(input: DeployActionInput): DeployActionPlan | undefined {
    const { game, outpost, target } = input;
    if (outpost.identifier.gameId !== game.identifier.id) {
      return undefined;
    }
    if (target.scope !== AppScope.Unit) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, game.identifier.id).values()];
    const player = this.getPlayerFromTurn(players, game.playerTurn);
    if (!player) {
      return undefined;
    }

    const unitDefinition = this.definitionService.get<UnitDefinition>(target);
    if (!unitDefinition) {
      return undefined;
    }

    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()];
    if (!this.canDeploy(game, player, outpost, unitDefinition)) {
      return undefined;
    }
    if (getUnitAtPosition(units, outpost.position) || !outpost.deployId) {
      return undefined;
    }
    if (!this.hasRoomForUnit(game.definition, player.identifier.id, units)) {
      return undefined;
    }

    const deploy = this.objectService.load<DeployObject>(AppScope.Deploy, { id: outpost.deployId, gameId: game.identifier.id, outpostId: outpost.identifier.id });
    const deployDefinition = deploy && this.definitionService.get<DeployDefinition>(deploy.definition);
    if (!deployDefinition || !deployDefinition.allowed.some(({ unit }) => sameKey(unit, target))) {
      return undefined;
    }

    const attacks = this.getAttackDefinitions(unitDefinition.attacks);
    if (!attacks) {
      return undefined;
    }

    const id = generateUnitId(units.map((unit) => unit.identifier.id));
    return {
      name: DEPLOY_ACTION,
      player,
      ...fillNewUnit(game.identifier.id, player.identifier.id, id, unitDefinition, attacks, outpost.position),
      cost: unitDefinition.fundsCost,
    };
  }

  private getPlayerFromTurn(players: PlayerObject[], turn: number): PlayerObject | undefined {
    return players.find(({ order }) => order === turn);
  }

  private canDeploy(game: GameObject, player: PlayerObject, outpost: OutpostObject, definition: UnitDefinition): boolean {
    if (player.order !== game.playerTurn) {
      return false;
    }
    if (outpost.playerId !== player.identifier.id) {
      return false;
    }
    if (player.funds < definition.fundsCost) {
      return false;
    }
    return true;
  }

  private hasRoomForUnit(key: DefinitionKey, playerId: string, units: UnitObject[]): boolean {
    const definition = this.definitionService.get<GameDefinition>(key);
    return definition !== undefined && units.filter((unit) => unit.playerId === playerId).length < definition.unitsMax;
  }

  private getAttackDefinitions(keys: DefinitionKey[]): AttackDefinition[] | undefined {
    const definitions = keys.map((key) => this.definitionService.get<AttackDefinition>(key));
    return definitions.every((definition): definition is AttackDefinition => definition !== undefined) ? definitions : undefined;
  }

  preview({ player, unit, move, attacks, transport, supply, cost }: DeployActionPlan): DeployActionResult {
    return { name: DEPLOY_ACTION, player: { ...player, funds: player.funds - cost }, unit: { ...unit, moved: true, acted: true }, move, attacks, transport, supply };
  }

  commit({ player, unit, move, attacks, transport, supply }: DeployActionResult): boolean {
    this.objectService.save<UnitObject>(AppScope.Unit, unit);
    this.objectService.save<MoveObject>(AppScope.Move, move);
    for (const attack of attacks) {
      this.objectService.save<AttackObject>(AppScope.Attack, attack);
    }
    if (transport) {
      this.objectService.save<TransportObject>(AppScope.Transport, transport);
    }
    if (supply) {
      this.objectService.save<SupplyObject>(AppScope.Supply, supply);
    }
    this.objectService.save<PlayerObject>(AppScope.Player, player);
    return true;
  }
};
