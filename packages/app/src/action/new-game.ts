import {
  BaseActionService,
  type DefinitionKey,
  type DefinitionService,
  type GameDefinition,
  type GameObject,
  type MapDefinition,
  type MapObject,
  type MapOutpostDefinition,
  type MapUnitDefinition,
  type MovementObject,
  type NewGameActionInput,
  type NewGameActionOutput,
  type NewGameActionPlan,
  type NewGameActionResult,
  type ObjectService,
  type OffenseDefinition,
  type OffenseObject,
  type OutpostObject,
  type PlayerDefinition,
  type PlayerObject,
  Scope,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
} from "@tac-tics/api";
import {
  fillNewGame,
  fillNewMovement,
  fillNewOffense,
  fillNewOutpost,
  fillNewPlayer,
  fillNewTransport,
  fillNewUnit,
  generateGameId,
  generateMovementId,
  generateOffenseId,
  generateOutpostId,
  generatePlayerId,
  generateTransportId,
  generateUnitId,
  getPlayersFromMap,
  sameKey,
} from "../common";

export const NEW_GAME_ACTION = { scope: "action", name: "new-game" };

/**
 * Creates a game of a game definition on an existing map, with the players, outposts and units its map definition places.
 * The players are the ones that hold the outposts and units of the map definition, taking their turns in the order they
 * first hold one, and the game starts on the first turn of the first of them.
 *
 * A game is refused when its map does not exist, when the map definition names no players or more than the game definition
 * allows, or when a player, unit or offense it names is not defined. Everything in the game is saved before the game itself,
 * so a saved game always has its players, outposts and units.
 */
export class NewGameActionService extends BaseActionService<NewGameActionInput, NewGameActionPlan, NewGameActionResult, NewGameActionOutput> {
  constructor(
    private definitionService: DefinitionService,
    private objectService: ObjectService,
  ) {
    super();
  }

  plan(input: NewGameActionInput): NewGameActionPlan | undefined {
    const { definition, target, mapId } = input;
    if (target.scope !== Scope.Game) {
      return undefined;
    }

    const gameDefinition = this.definitionService.get<GameDefinition>(target);
    if (!gameDefinition) {
      return undefined;
    }

    const map = this.objectService.load<MapObject>(Scope.Map, { id: mapId });
    const mapDefinition = map && this.definitionService.get<MapDefinition>(map.definition);
    if (!mapDefinition) {
      return undefined;
    }

    const keys = getPlayersFromMap([...mapDefinition.outposts, ...mapDefinition.units]);
    if (keys.length === 0 || keys.length > gameDefinition.playersMax) {
      return undefined;
    }
    if (!keys.every((key) => this.definitionService.get<PlayerDefinition>(key))) {
      return undefined;
    }

    const id = generateGameId([...this.objectService.loadAll<GameObject>(Scope.Game).values()].map(({ identifier }) => identifier.id));
    const players = this.fillPlayersFromMap(id, keys);
    const outposts = this.fillOutpostsFromMap(id, players, mapDefinition.outposts);
    const forces = this.fillUnitsFromMap(id, players, mapDefinition.units);
    if (!forces) {
      return undefined;
    }

    return { definition, game: fillNewGame(id, target, mapId), players, outposts, ...forces };
  }

  private fillPlayersFromMap(gameId: string, keys: DefinitionKey[]): PlayerObject[] {
    const players: PlayerObject[] = [];
    for (const [order, key] of keys.entries()) {
      players.push(fillNewPlayer(gameId, generatePlayerId(players.map(({ identifier }) => identifier.id)), key, order));
    }
    return players;
  }

  private fillOutpostsFromMap(gameId: string, players: PlayerObject[], placements: MapOutpostDefinition[]): OutpostObject[] {
    const outposts: OutpostObject[] = [];
    for (const { definition: key, positions, player } of placements) {
      const playerId = player && this.getPlayerIdFromDefinition(players, player);
      for (const position of positions) {
        outposts.push(fillNewOutpost(gameId, playerId, generateOutpostId(outposts.map(({ identifier }) => identifier.id)), key, position));
      }
    }
    return outposts;
  }

  private getPlayerIdFromDefinition(players: PlayerObject[], key: DefinitionKey): string | undefined {
    return players.find(({ definition }) => sameKey(definition, key))?.identifier.id;
  }

  private fillUnitsFromMap(gameId: string, players: PlayerObject[], placements: MapUnitDefinition[]): Pick<NewGameActionPlan, "units" | "movements" | "offenses" | "transports"> | undefined {
    const units: UnitObject[] = [];
    const movements: MovementObject[] = [];
    const offenses: OffenseObject[] = [];
    const transports: TransportObject[] = [];
    for (const { definition: key, positions, player } of placements) {
      const playerId = this.getPlayerIdFromDefinition(players, player);
      const unitDefinition = this.definitionService.get<UnitDefinition>(key);
      const offenseDefinitions = unitDefinition && this.getOffenseDefinitions(unitDefinition.offenses);
      if (!playerId || !unitDefinition || !offenseDefinitions) {
        return undefined;
      }

      for (const position of positions) {
        const id = generateUnitId(units.map(({ identifier }) => identifier.id));
        const movement = fillNewMovement(gameId, id, generateMovementId([]), unitDefinition.movement, unitDefinition.fuelMax);
        const held: OffenseObject[] = [];
        for (const { definition: offense, ammoMax } of offenseDefinitions) {
          held.push(fillNewOffense(gameId, id, generateOffenseId(held.map(({ identifier }) => identifier.id)), offense, ammoMax));
        }
        const transport = unitDefinition.transport && fillNewTransport(gameId, id, generateTransportId([]), unitDefinition.transport);

        units.push(fillNewUnit(gameId, playerId, id, unitDefinition.definition, movement.identifier.id, held.map(({ identifier }) => identifier.id), transport?.identifier.id, position));
        movements.push(movement);
        offenses.push(...held);
        if (transport) {
          transports.push(transport);
        }
      }
    }
    return { units, movements, offenses, transports };
  }

  private getOffenseDefinitions(keys: DefinitionKey[]): OffenseDefinition[] | undefined {
    const definitions = keys.map((key) => this.definitionService.get<OffenseDefinition>(key));
    return definitions.every((definition): definition is OffenseDefinition => definition !== undefined) ? definitions : undefined;
  }

  preview({ game, players, outposts, units, movements, offenses, transports }: NewGameActionPlan): NewGameActionResult {
    return { game, players, outposts, units, movements, offenses, transports };
  }

  commit({ game, players, outposts, units, movements, offenses, transports }: NewGameActionResult): NewGameActionOutput {
    for (const player of players) {
      this.objectService.save<PlayerObject>(Scope.Player, player);
    }
    for (const outpost of outposts) {
      this.objectService.save<OutpostObject>(Scope.Outpost, outpost);
    }
    for (const unit of units) {
      this.objectService.save<UnitObject>(Scope.Unit, unit);
    }
    for (const movement of movements) {
      this.objectService.save<MovementObject>(Scope.Movement, movement);
    }
    for (const offense of offenses) {
      this.objectService.save<OffenseObject>(Scope.Offense, offense);
    }
    for (const transport of transports) {
      this.objectService.save<TransportObject>(Scope.Transport, transport);
    }
    this.objectService.save<GameObject>(Scope.Game, game);
    return { definition: NEW_GAME_ACTION, game, players, outposts, units, movements, offenses, transports };
  }
};
