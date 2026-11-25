import {
  BaseActionService,
  type DefinitionService,
  type DeployActionInput,
  type DeployActionOutput,
  type DeployActionPlan,
  type DeployActionResult,
  type MovementObject,
  type ObjectService,
  type OffenseDefinition,
  type OffenseObject,
  type PlayerObject,
  Scope,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api";
import {
  canDeploy,
  fillNewMovement,
  fillNewOffense,
  fillNewTransport,
  fillNewUnit,
  generateMovementId,
  generateOffenseId,
  generateTransportId,
  generateUnitId,
  getPlayerFromTurn,
  getUnitAtPosition,
} from "../../common";

export const DEPLOY_ACTION = { scope: "action", name: "deploy" };

export class DeployActionService extends BaseActionService<DeployActionInput, DeployActionPlan, DeployActionResult, DeployActionOutput> {
  constructor(
    private definitionService: DefinitionService,
    private objectService: ObjectService,
  ) {
    super();
  }

  plan(input: DeployActionInput): DeployActionPlan | undefined {
    const { definition, game, outpost, target } = input;
    if (outpost.identifier.gameId !== game.identifier.id) {
      return undefined;
    }
    if (target.scope !== Scope.Unit) {
      return undefined;
    }

    const players = [...this.objectService.loadAllFromGame<PlayerObject>(Scope.Player, game.identifier.id).values()];
    const player = getPlayerFromTurn(players, game.playerTurn);
    if (!player) {
      return undefined;
    }

    const unitDefinition = this.definitionService.get<UnitDefinition>(target);
    if (!unitDefinition) {
      return undefined;
    }

    const units = [...this.objectService.loadAllFromGame<UnitObject>(Scope.Unit, game.identifier.id).values()];
    if (!canDeploy(game, player, outpost, unitDefinition)) {
      return undefined;
    }
    if (getUnitAtPosition(units, outpost.position)) {
      return undefined;
    }

    const id = generateUnitId(units.map((unit) => unit.identifier.id));
    const movement = fillNewMovement(game.identifier.id, id, generateMovementId([]), unitDefinition.movement, unitDefinition.fuelMax);
    const offenses: OffenseObject[] = [];
    for (const key of unitDefinition.offenses) {
      const offense = this.definitionService.get<OffenseDefinition>(key);
      if (!offense) {
        return undefined;
      }
      offenses.push(fillNewOffense(game.identifier.id, id, generateOffenseId(offenses.map(({ identifier }) => identifier.id)), key, offense.ammoMax));
    }
    const transport = unitDefinition.transport && fillNewTransport(game.identifier.id, id, generateTransportId([]), unitDefinition.transport);

    return {
      definition,
      player,
      unit: fillNewUnit(game.identifier.id, player.identifier.id, id, unitDefinition.definition, movement.identifier.id, offenses.map(({ identifier }) => identifier.id), transport?.identifier.id, outpost.position),
      movement,
      offenses,
      transport,
      cost: unitDefinition.fundsCost,
    };
  }

  preview({ player, unit, movement, offenses, transport, cost }: DeployActionPlan): DeployActionResult {
    return { player: { ...player, funds: player.funds - cost }, unit, movement, offenses, transport };
  }

  commit({ player, unit, movement, offenses, transport }: DeployActionResult): DeployActionOutput {
    this.objectService.save<UnitObject>(Scope.Unit, unit);
    this.objectService.save<MovementObject>(Scope.Movement, movement);
    for (const offense of offenses) {
      this.objectService.save<OffenseObject>(Scope.Offense, offense);
    }
    if (transport) {
      this.objectService.save<TransportObject>(Scope.Transport, transport);
    }
    this.objectService.save<PlayerObject>(Scope.Player, player);
    return { definition: DEPLOY_ACTION, player, unit, movement, offenses, transport };
  }
};
