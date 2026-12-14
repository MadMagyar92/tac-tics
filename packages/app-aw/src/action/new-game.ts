import type { ActionHandler, Definition, DefinitionKey, DefinitionService, ObjectService } from "@tac-tics/api";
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
  type TeamDefinition,
  type TeamObject,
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
  fillNewTeam,
  fillNewUnit,
  generateDeployId,
  generateGameId,
  generateOutpostId,
  generatePlayerId,
  generateTeamId,
  generateUnitId,
} from "../common/fillers";

export const NEW_GAME_ACTION = "new-game";

/**
 * Creates a game of a game definition on an existing map, with the players, outposts and units its map definition places, and a deploy for each outpost
 * whose definition deploys units. The players are the ones that hold the outposts and units of the map definition, taking their turns in the order they
 * first hold one, and dealt by that order onto the teams the game definition names, one onto each team in turn, passing over a team once it holds the
 * players of its team definition, with a team no player is dealt onto left out, or onto no team in a free-for-all, whose game definition names none.
 * The game starts on the first turn of the first of them, whose daily fuel, funds, repair and supply follow it, as they follow the end of a turn.
 *
 * A game is refused when the definition of its map is not defined, when the map definition names no players, more than the game definition
 * allows or more than its teams hold, or when a player, team, outpost, unit or attack it names is not defined. Everything in the game is saved
 * before the game itself, so a saved game always has its players, outposts and units.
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

    const teamDefinitions = this.getDefinitions<TeamDefinition>(gameDefinition.teams);
    if (!teamDefinitions) {
      return undefined;
    }

    const id = generateGameId([...this.objectService.loadAll<GameObject>(AppScope.Game).values()].map(({ identifier }) => identifier.id));
    const players = this.fillPlayersFromMap(id, keys);
    const teams = this.fillTeamsFromPlayers(id, players.map(({ identifier }) => identifier.id), teamDefinitions);
    const outposts = this.fillOutpostsFromMap(id, players, mapDefinition.outposts);
    const forces = this.fillUnitsFromMap(id, players, mapDefinition.units);
    if (!teams || !outposts || !forces) {
      return undefined;
    }

    return { name: NEW_GAME_ACTION, game: fillNewGame(id, target, map.identifier.id), players, teams, ...outposts, ...forces };
  }

  private getPlayersFromMap(placements: (MapOutpostDefinition | MapUnitDefinition)[]): DefinitionKey[] {
    return placements.reduce<DefinitionKey[]>((players, { player }) => (player && !players.some((key) => sameKey(key, player)) ? [...players, { ...player }] : players), []);
  }

  private getDefinitions<T extends Definition>(keys: DefinitionKey[]): T[] | undefined {
    const definitions = keys.map((key) => this.definitionService.get<T>(key));
    return definitions.every((definition): definition is T => definition !== undefined) ? definitions : undefined;
  }

  private fillPlayersFromMap(gameId: string, keys: DefinitionKey[]): PlayerObject[] {
    const players: PlayerObject[] = [];
    for (const [order, key] of keys.entries()) {
      players.push(fillNewPlayer(gameId, generatePlayerId(players.map(({ identifier }) => identifier.id)), key, order));
    }
    return players;
  }

  private fillTeamsFromPlayers(gameId: string, playerIds: string[], definitions: TeamDefinition[]): TeamObject[] | undefined {
    if (definitions.length === 0) {
      return [];
    }

    const dealt = definitions.map((): string[] => []);
    let next = 0;
    for (const playerId of playerIds) {
      const index = definitions.map((_definition, offset) => (next + offset) % definitions.length).find((team) => dealt[team].length < definitions[team].playersMax);
      if (index === undefined) {
        return undefined;
      }
      dealt[index].push(playerId);
      next = index + 1;
    }

    const teams: TeamObject[] = [];
    for (const [index, ids] of dealt.entries()) {
      if (ids.length > 0) {
        teams.push(fillNewTeam(gameId, generateTeamId(teams.map(({ identifier }) => identifier.id)), definitions[index].definition, ids));
      }
    }
    return teams;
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
      const attackDefinitions = unitDefinition && this.getDefinitions<AttackDefinition>(unitDefinition.attacks);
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

  preview({ game, players, teams, outposts, deploys, units, moves, attacks, transports, supplies }: NewGameActionPlan): NewGameActionResult {
    return { name: NEW_GAME_ACTION, game, players, teams, outposts, deploys, units, moves, attacks, transports, supplies };
  }

  commit({ game, players, teams, outposts, deploys, units, moves, attacks, transports, supplies }: NewGameActionResult): boolean {
    for (const player of players) {
      this.objectService.save<PlayerObject>(AppScope.Player, player);
    }
    for (const team of teams) {
      this.objectService.save<TeamObject>(AppScope.Team, team);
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
