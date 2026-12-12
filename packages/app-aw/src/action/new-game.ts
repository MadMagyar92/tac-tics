import type { ActionHandler, DefinitionKey, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type AttackDefinition,
  type AttackObject,
  type DeployObject,
  type GameDefinition,
  type GameObject,
  type MapDefinition,
  type MapOutpostDefinition,
  type MapUnitDefinition,
  type MoveObject,
  type NewGameActionInput,
  type NewGameActionPlan,
  type NewGameActionResult,
  type OutpostDefinition,
  type OutpostObject,
  type PlayerDefinition,
  type PlayerObject,
  type SupplyObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api-aw";
import { sameKey } from "@tac-tics/app";
import {
  fillNewDeploy,
  fillNewGame,
  fillNewOutpost,
  fillNewPlayer,
  fillNewUnit,
  generateDeployId,
  generateGameId,
  generateOutpostId,
  generatePlayerId,
  generateUnitId,
} from "../common/fillers";

export const NEW_GAME_ACTION = "new-game";

/**
 * Creates a game of a game definition on an existing map, with the players, outposts and units its map definition places, and a deploy for each outpost
 * whose definition deploys units. The players are the ones that hold the outposts and units of the map definition, taking their turns in the order they
 * first hold one, and the game starts on the first turn of the first of them, whose daily fuel, funds, repair and supply follow it, as they follow the end of a turn.
 *
 * A game is refused when the definition of its map is not defined, when the map definition names no players or more than the game definition
 * allows, or when a player, outpost, unit or attack it names is not defined. Everything in the game is saved before the game itself,
 * so a saved game always has its players, outposts and units.
 */
export class NewGameActionHandler implements ActionHandler<NewGameActionInput, NewGameActionPlan, NewGameActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return NEW_GAME_ACTION;
  }

  plan(input: NewGameActionInput): NewGameActionPlan | undefined {
    const { map, target } = input;
    if (target.scope !== AppScope.Game) {
      return undefined;
    }

    const gameDefinition = this.definitionService.get<GameDefinition>(target);
    if (!gameDefinition) {
      return undefined;
    }

    const mapDefinition = this.definitionService.get<MapDefinition>(map.definition);
    if (!mapDefinition) {
      return undefined;
    }

    const keys = this.getPlayersFromMap([...mapDefinition.outposts, ...mapDefinition.units]);
    if (keys.length === 0 || keys.length > gameDefinition.playersMax) {
      return undefined;
    }
    if (!keys.every((key) => this.definitionService.get<PlayerDefinition>(key))) {
      return undefined;
    }

    const id = generateGameId([...this.objectService.loadAll<GameObject>(AppScope.Game).values()].map(({ identifier }) => identifier.id));
    const players = this.fillPlayersFromMap(id, keys);
    const outposts = this.fillOutpostsFromMap(id, players, mapDefinition.outposts);
    const forces = this.fillUnitsFromMap(id, players, mapDefinition.units);
    if (!outposts || !forces) {
      return undefined;
    }

    return { name: NEW_GAME_ACTION, game: fillNewGame(id, target, map.identifier.id), players, ...outposts, ...forces };
  }

  private getPlayersFromMap(placements: (MapOutpostDefinition | MapUnitDefinition)[]): DefinitionKey[] {
    return placements.reduce<DefinitionKey[]>((players, { player }) => (player && !players.some((key) => sameKey(key, player)) ? [...players, { ...player }] : players), []);
  }

  private fillPlayersFromMap(gameId: string, keys: DefinitionKey[]): PlayerObject[] {
    const players: PlayerObject[] = [];
    for (const [order, key] of keys.entries()) {
      players.push(fillNewPlayer(gameId, generatePlayerId(players.map(({ identifier }) => identifier.id)), key, order));
    }
    return players;
  }

  private fillOutpostsFromMap(gameId: string, players: PlayerObject[], placements: MapOutpostDefinition[]): Pick<NewGameActionPlan, "outposts" | "deploys"> | undefined {
    const outposts: OutpostObject[] = [];
    const deploys: DeployObject[] = [];
    for (const { definition: key, positions, player } of placements) {
      const playerId = player && this.getPlayerFromDefinition(players, player)?.identifier.id;
      const outpostDefinition = this.definitionService.get<OutpostDefinition>(key);
      if (!outpostDefinition) {
        return undefined;
      }

      for (const position of positions) {
        const id = generateOutpostId(outposts.map(({ identifier }) => identifier.id));
        const deploy = outpostDefinition.deploy && fillNewDeploy(gameId, id, generateDeployId([]), outpostDefinition.deploy);
        outposts.push(fillNewOutpost(gameId, playerId, id, key, deploy?.identifier.id, position));
        if (deploy) {
          deploys.push(deploy);
        }
      }
    }
    return { outposts, deploys };
  }

  private getPlayerFromDefinition(players: PlayerObject[], key: DefinitionKey): PlayerObject | undefined {
    return players.find(({ definition }) => sameKey(definition, key));
  }

  private fillUnitsFromMap(gameId: string, players: PlayerObject[], placements: MapUnitDefinition[]): Pick<NewGameActionPlan, "units" | "moves" | "attacks" | "transports" | "supplies"> | undefined {
    const units: UnitObject[] = [];
    const moves: MoveObject[] = [];
    const attacks: AttackObject[] = [];
    const transports: TransportObject[] = [];
    const supplies: SupplyObject[] = [];
    for (const { definition: key, positions, player } of placements) {
      const playerId = this.getPlayerFromDefinition(players, player)?.identifier.id;
      const unitDefinition = this.definitionService.get<UnitDefinition>(key);
      const attackDefinitions = unitDefinition && this.getAttackDefinitions(unitDefinition.attacks);
      if (!playerId || !unitDefinition || !attackDefinitions) {
        return undefined;
      }

      for (const position of positions) {
        const filled = fillNewUnit(gameId, playerId, generateUnitId(units.map(({ identifier }) => identifier.id)), unitDefinition, attackDefinitions, position);
        units.push(filled.unit);
        moves.push(filled.move);
        attacks.push(...filled.attacks);
        if (filled.transport) {
          transports.push(filled.transport);
        }
        if (filled.supply) {
          supplies.push(filled.supply);
        }
      }
    }
    return { units, moves, attacks, transports, supplies };
  }

  private getAttackDefinitions(keys: DefinitionKey[]): AttackDefinition[] | undefined {
    const definitions = keys.map((key) => this.definitionService.get<AttackDefinition>(key));
    return definitions.every((definition): definition is AttackDefinition => definition !== undefined) ? definitions : undefined;
  }

  preview({ game, players, outposts, deploys, units, moves, attacks, transports, supplies }: NewGameActionPlan): NewGameActionResult {
    return { name: NEW_GAME_ACTION, game, players, outposts, deploys, units, moves, attacks, transports, supplies };
  }

  commit({ game, players, outposts, deploys, units, moves, attacks, transports, supplies }: NewGameActionResult): boolean {
    for (const player of players) {
      this.objectService.save<PlayerObject>(AppScope.Player, player);
    }
    for (const outpost of outposts) {
      this.objectService.save<OutpostObject>(AppScope.Outpost, outpost);
    }
    for (const deploy of deploys) {
      this.objectService.save<DeployObject>(AppScope.Deploy, deploy);
    }
    for (const unit of units) {
      this.objectService.save<UnitObject>(AppScope.Unit, unit);
    }
    for (const move of moves) {
      this.objectService.save<MoveObject>(AppScope.Move, move);
    }
    for (const attack of attacks) {
      this.objectService.save<AttackObject>(AppScope.Attack, attack);
    }
    for (const transport of transports) {
      this.objectService.save<TransportObject>(AppScope.Transport, transport);
    }
    for (const supply of supplies) {
      this.objectService.save<SupplyObject>(AppScope.Supply, supply);
    }
    this.objectService.save<GameObject>(AppScope.Game, game);
    return true;
  }
};
