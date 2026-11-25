import {
  type DefinitionKey,
  type GameObject,
  type MapObject,
  type MovementObject,
  type OffenseObject,
  type OutpostObject,
  type PlayerObject,
  type Position,
  Scope,
  type TerrainObject,
  type TransportObject,
  type UnitObject,
} from "@tac-tics/api";

/**
 * Fill a new movement for a unit.
 *
 * @param gameId game the unit is in
 * @param unitId unit the movement belongs to
 * @param id identifier of the new movement
 * @param key movement definition of the unit
 * @param fuel fuel the movement starts with
 * @returns the new movement
 */
export function fillNewMovement(gameId: string, unitId: string, id: string, key: DefinitionKey, fuel: number): MovementObject {
  return {
    identifier: { id, gameId, unitId },
    definition: { ...key },
    fuel,
  };
};

/**
 * Fill a new offense for a unit, with the ammo it starts with.
 * The key is copied, so the offense does not share it with its definition.
 *
 * @param gameId game the unit is in
 * @param unitId unit the offense belongs to
 * @param id identifier of the new offense
 * @param key offense definition of the unit
 * @param ammo ammo the offense starts with
 * @returns the new offense
 */
export function fillNewOffense(gameId: string, unitId: string, id: string, key: DefinitionKey, ammo: number): OffenseObject {
  return {
    identifier: { id, gameId, unitId },
    definition: { ...key },
    ammo,
  };
};

/**
 * Fill a new transport for a unit, holding no units.
 * The key is copied, so the transport does not share it with its definition.
 *
 * @param gameId game the unit is in
 * @param unitId unit the transport belongs to
 * @param id identifier of the new transport
 * @param key transport definition of the unit
 * @returns the new transport
 */
export function fillNewTransport(gameId: string, unitId: string, id: string, key: DefinitionKey): TransportObject {
  return {
    identifier: { id, gameId, unitId },
    definition: { ...key },
    unitIds: [],
  };
};

/**
 * Fill a new unit for a player, at full health, that has neither moved nor acted.
 * The key and position are copied, so the unit does not share them with what it was made from.
 *
 * @param gameId game the unit is in
 * @param playerId player the unit belongs to
 * @param id identifier of the new unit
 * @param key unit definition of the unit
 * @param movementId identifier of the unit's movement
 * @param offenseIds identifiers of the unit's offenses
 * @param transportId identifier of the unit's transport, if it can transport units
 * @param position square the unit stands on
 * @returns the new unit
 */
export function fillNewUnit(gameId: string, playerId: string, id: string, key: DefinitionKey, movementId: string, offenseIds: string[], transportId: string | undefined, position: Position): UnitObject {
  return {
    identifier: { id, gameId },
    definition: { ...key },
    position: { ...position },
    moved: false,
    acted: false,
    health: 100,
    playerId,
    movementId,
    offenseIds,
    transportId,
  };
};

/**
 * Fill a new map for a map definition.
 * The key is copied, so the map does not share it with its definition.
 *
 * @param id identifier of the new map
 * @param key map definition of the map
 * @returns the new map
 */
export function fillNewMap(id: string, key: DefinitionKey): MapObject {
  return {
    identifier: { id },
    definition: { ...key },
  };
};

/**
 * Fill a new square of static terrain for a map.
 * The key and position are copied, so the terrain does not share them with what it was made from.
 *
 * @param mapId map the terrain is on
 * @param id identifier of the new terrain
 * @param key terrain definition of the square
 * @param position square the terrain covers
 * @returns the new terrain
 */
export function fillNewTerrain(mapId: string, id: string, key: DefinitionKey, position: Position): TerrainObject {
  return {
    identifier: { id, mapId },
    definition: { ...key },
    position: { ...position },
  };
};

/**
 * Fill a new game on a map, at its first turn, with the first player to play.
 * The key is copied, so the game does not share it with its definition.
 *
 * @param id identifier of the new game
 * @param key game definition of the game
 * @param mapId map the game is played on
 * @returns the new game
 */
export function fillNewGame(id: string, key: DefinitionKey, mapId: string): GameObject {
  return {
    identifier: { id },
    definition: { ...key },
    turn: 0,
    playerTurn: 0,
    mapId,
  };
};

/**
 * Fill a new player of a game, with no funds.
 * The key is copied, so the player does not share it with its definition.
 *
 * @param gameId game the player is in
 * @param id identifier of the new player
 * @param key player definition of the player
 * @param order turn of the player in the game
 * @returns the new player
 */
export function fillNewPlayer(gameId: string, id: string, key: DefinitionKey, order: number): PlayerObject {
  return {
    identifier: { id, gameId },
    definition: { ...key },
    order,
    funds: 0,
  };
};

/**
 * Fill a new outpost of a game, at full health, held by a player or by nobody.
 * The key and position are copied, so the outpost does not share them with what it was made from.
 *
 * @param gameId game the outpost is in
 * @param playerId player who holds the outpost, if anyone does
 * @param id identifier of the new outpost
 * @param key outpost definition of the outpost
 * @param position square the outpost covers
 * @returns the new outpost
 */
export function fillNewOutpost(gameId: string, playerId: string | undefined, id: string, key: DefinitionKey, position: Position): OutpostObject {
  return {
    identifier: { id, gameId },
    definition: { ...key },
    position: { ...position },
    health: 20,
    playerId,
  };
};

/**
 * Generate the next identifier of a scope, one past the highest of its ids.
 * Ids of other scopes, or that do not follow the pattern, are left out.
 *
 * @param scope scope the identifier is for
 * @param ids identifiers already taken
 * @returns the next identifier
 */
export function generateId(scope: Scope, ids: string[]): string {
  const pattern = new RegExp(`^${scope}-(\\d+)$`);
  const numbers = ids.map((id) => pattern.exec(id)).flatMap((match) => (match ? [Number(match[1])] : []));
  return `${scope}-${Math.max(0, ...numbers) + 1}`;
};

/**
 * Generate the next unit identifier.
 *
 * @param ids identifiers already taken
 * @returns the next unit identifier
 */
export function generateUnitId(ids: string[]): string {
  return generateId(Scope.Unit, ids);
};

/**
 * Generate the next movement identifier.
 *
 * @param ids identifiers already taken
 * @returns the next movement identifier
 */
export function generateMovementId(ids: string[]): string {
  return generateId(Scope.Movement, ids);
};

/**
 * Generate the next offense identifier.
 *
 * @param ids identifiers already taken
 * @returns the next offense identifier
 */
export function generateOffenseId(ids: string[]): string {
  return generateId(Scope.Offense, ids);
};

/**
 * Generate the next transport identifier.
 *
 * @param ids identifiers already taken
 * @returns the next transport identifier
 */
export function generateTransportId(ids: string[]): string {
  return generateId(Scope.Transport, ids);
};

/**
 * Generate the next map identifier.
 *
 * @param ids identifiers already taken
 * @returns the next map identifier
 */
export function generateMapId(ids: string[]): string {
  return generateId(Scope.Map, ids);
};

/**
 * Generate the next terrain identifier.
 *
 * @param ids identifiers already taken
 * @returns the next terrain identifier
 */
export function generateTerrainId(ids: string[]): string {
  return generateId(Scope.Terrain, ids);
};

/**
 * Generate the next game identifier.
 *
 * @param ids identifiers already taken
 * @returns the next game identifier
 */
export function generateGameId(ids: string[]): string {
  return generateId(Scope.Game, ids);
};

/**
 * Generate the next player identifier.
 *
 * @param ids identifiers already taken
 * @returns the next player identifier
 */
export function generatePlayerId(ids: string[]): string {
  return generateId(Scope.Player, ids);
};

/**
 * Generate the next outpost identifier.
 *
 * @param ids identifiers already taken
 * @returns the next outpost identifier
 */
export function generateOutpostId(ids: string[]): string {
  return generateId(Scope.Outpost, ids);
};
