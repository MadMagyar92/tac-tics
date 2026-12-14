import type { DefinitionKey, Position } from "@tac-tics/api";
import {
  AppScope,
  type AttackDefinition,
  type AttackObject,
  type CaptureObject,
  type DeployObject,
  type GameObject,
  type MapObject,
  type MoveObject,
  type OutpostObject,
  type PlayerObject,
  type StealthObject,
  type SupplyObject,
  type TeamObject,
  type TerrainObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
  type WinObject,
} from "@tac-tics/api-aw";

/**
 * Fill a new move for a unit.
 *
 * @param gameId game the unit is in
 * @param unitId unit the move belongs to
 * @param id identifier of the new move
 * @param key move definition of the unit
 * @param fuel fuel the move starts with
 * @returns the new move
 */
export function fillNewMove(gameId: string, unitId: string, id: string, key: DefinitionKey, fuel: number): MoveObject {
  return {
    identifier: { id, gameId, unitId },
    definition: { ...key },
    fuel,
  };
};

/**
 * Fill a new attack for a unit, with the ammo it starts with.
 * The key is copied, so the attack does not share it with its definition.
 *
 * @param gameId game the unit is in
 * @param unitId unit the attack belongs to
 * @param id identifier of the new attack
 * @param key attack definition of the unit
 * @param ammo ammo the attack starts with
 * @returns the new attack
 */
export function fillNewAttack(gameId: string, unitId: string, id: string, key: DefinitionKey, ammo: number): AttackObject {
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
 * Fill a new supply for a unit, which marks the unit as one that supplies the units next to it.
 * The key is copied, so the supply does not share it with its definition.
 *
 * @param gameId game the unit is in
 * @param unitId unit the supply belongs to
 * @param id identifier of the new supply
 * @param key supply definition of the unit
 * @returns the new supply
 */
export function fillNewSupply(gameId: string, unitId: string, id: string, key: DefinitionKey): SupplyObject {
  return {
    identifier: { id, gameId, unitId },
    definition: { ...key },
  };
};

/**
 * Fill a new unit for a player, with a move of full fuel, an attack of full ammo for each of its attack definitions, an empty transport if it can transport units, and a supply if it can supply units.
 * The attacks take their ids in the order of their definitions, and every id other than the unit's is the first of its scope.
 *
 * @param gameId game the unit is in
 * @param playerId player the unit belongs to
 * @param id identifier of the new unit
 * @param definition unit definition with its move, fuel, transport and supply
 * @param attacks attack definitions of the unit, in order, with their ammo
 * @param position square the unit stands on
 * @returns the new unit, its move, its attacks, and its transport and supply, if it has them
 */
export function fillNewUnit(
  gameId: string,
  playerId: string,
  id: string,
  definition: UnitDefinition,
  attacks: AttackDefinition[],
  position: Position,
): { unit: UnitObject; move: MoveObject; attacks: AttackObject[]; transport: TransportObject | undefined; supply: SupplyObject | undefined } {
  const move = fillNewMove(gameId, id, generateMoveId([]), definition.move, definition.fuelMax);
  const filled: AttackObject[] = [];
  for (const { definition: key, ammoMax } of attacks) {
    filled.push(fillNewAttack(gameId, id, generateAttackId(filled.map(({ identifier }) => identifier.id)), key, ammoMax));
  }
  const transport = definition.transport && fillNewTransport(gameId, id, generateTransportId([]), definition.transport);
  const supply = definition.supply && fillNewSupply(gameId, id, generateSupplyId([]), definition.supply);

  return {
    unit: _fillNewUnit(gameId, playerId, id, definition.definition, move.identifier.id, filled.map(({ identifier }) => identifier.id), transport?.identifier.id, supply?.identifier.id, position),
    move,
    attacks: filled,
    transport,
    supply,
  };
};

/**
 * Fill a new unit for a player, at full health, that has neither moved, acted, started to capture an outpost nor gone into stealth.
 * The key and position are copied, so the unit does not share them with what it was made from.
 *
 * @param gameId game the unit is in
 * @param playerId player the unit belongs to
 * @param id identifier of the new unit
 * @param key unit definition of the unit
 * @param moveId identifier of the unit's move
 * @param attackIds identifiers of the unit's attacks
 * @param transportId identifier of the unit's transport, if it can transport units
 * @param supplyId identifier of the unit's supply, if it can supply units
 * @param position square the unit stands on
 * @returns the new unit
 */
function _fillNewUnit(
  gameId: string,
  playerId: string,
  id: string,
  key: DefinitionKey,
  moveId: string,
  attackIds: string[],
  transportId: string | undefined,
  supplyId: string | undefined,
  position: Position,
): UnitObject {
  return {
    identifier: { id, gameId },
    definition: { ...key },
    position: { ...position },
    moved: false,
    acted: false,
    health: 100,
    playerId,
    moveId,
    attackIds,
    transportId,
    captureId: undefined,
    supplyId,
    stealthId: undefined,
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
    winId: undefined,
  };
};

/**
 * Fill a new player of a game, with no funds, who is not defeated.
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
    defeated: false,
  };
};

/**
 * Fill a new team of a game, with the ids of the players on it.
 * The key and the ids are copied, so the team shares neither with its definition or the list given.
 *
 * @param gameId game the team is in
 * @param id identifier of the new team
 * @param key team definition of the team
 * @param playerIds ids of the players on the team
 * @returns the new team
 */
export function fillNewTeam(gameId: string, id: string, key: DefinitionKey, playerIds: string[]): TeamObject {
  return {
    identifier: { id, gameId },
    definition: { ...key },
    playerIds: [...playerIds],
  };
};

/**
 * Fill a new deploy for an outpost, which marks the outpost as one that deploys the units of its deploy definition.
 * The key is copied, so the deploy does not share it with its definition.
 *
 * @param gameId game the outpost is in
 * @param outpostId outpost the deploy belongs to
 * @param id identifier of the new deploy
 * @param key deploy definition of the outpost
 * @returns the new deploy
 */
export function fillNewDeploy(gameId: string, outpostId: string, id: string, key: DefinitionKey): DeployObject {
  return {
    identifier: { id, gameId, outpostId },
    definition: { ...key },
  };
};

/**
 * Fill a new outpost of a game, held by a player or by nobody.
 * The key and position are copied, so the outpost does not share them with what it was made from.
 *
 * @param gameId game the outpost is in
 * @param playerId player who holds the outpost, if anyone does
 * @param id identifier of the new outpost
 * @param key outpost definition of the outpost
 * @param deployId identifier of the outpost's deploy, if it can deploy units
 * @param position square the outpost covers
 * @returns the new outpost
 */
export function fillNewOutpost(gameId: string, playerId: string | undefined, id: string, key: DefinitionKey, deployId: string | undefined, position: Position): OutpostObject {
  return {
    identifier: { id, gameId },
    definition: { ...key },
    position: { ...position },
    playerId,
    deployId,
  };
};

/**
 * Fill a new capture by a unit of the outpost it stands on, with the 20 health the outpost has before anyone captures it.
 * The key is copied, so the capture does not share it with its definition.
 *
 * @param gameId game the unit is in
 * @param unitId unit the capture belongs to
 * @param id identifier of the new capture
 * @param key capture definition of the unit
 * @returns the new capture
 */
export function fillNewCapture(gameId: string, unitId: string, id: string, key: DefinitionKey): CaptureObject {
  return {
    identifier: { id, gameId, unitId },
    definition: { ...key },
    health: 20,
  };
};

/**
 * Fill a new stealth for a unit that goes into stealth, such as a sub that dives.
 * It holds nothing but its identifier and a copy of its definition, whose cost in fuel the unit spends each day in place of its own daily fuel while it is in stealth.
 *
 * @param gameId game the unit is in
 * @param unitId unit the stealth belongs to
 * @param id identifier of the new stealth
 * @param key stealth definition of the unit
 * @returns the new stealth
 */
export function fillNewStealth(gameId: string, unitId: string, id: string, key: DefinitionKey): StealthObject {
  return {
    identifier: { id, gameId, unitId },
    definition: { ...key },
  };
};

/**
 * Fill a new win of a game, won by a player or a team, or drawn, on the turn the game ends, for the reason of the passive action that ends it.
 * The key is copied, so the win does not share it with its definition, which names the win condition that is met.
 *
 * @param gameId game that is over
 * @param id identifier of the new win
 * @param key win definition of the win condition that is met
 * @param winner player who wins a free-for-all, or team who wins a game of teams, neither for a draw
 * @param turn turn the game ends on
 * @param reason name of the passive action that ends the game
 * @returns the new win
 */
export function fillNewWin(gameId: string, id: string, key: DefinitionKey, winner: Pick<WinObject, "playerId" | "teamId">, turn: number, reason: string): WinObject {
  return {
    identifier: { id, gameId },
    definition: { ...key },
    playerId: winner.playerId,
    teamId: winner.teamId,
    turn,
    reason,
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
export function generateId(scope: AppScope, ids: string[]): string {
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
  return generateId(AppScope.Unit, ids);
};

/**
 * Generate the next move identifier.
 *
 * @param ids identifiers already taken
 * @returns the next move identifier
 */
export function generateMoveId(ids: string[]): string {
  return generateId(AppScope.Move, ids);
};

/**
 * Generate the next attack identifier.
 *
 * @param ids identifiers already taken
 * @returns the next attack identifier
 */
export function generateAttackId(ids: string[]): string {
  return generateId(AppScope.Attack, ids);
};

/**
 * Generate the next transport identifier.
 *
 * @param ids identifiers already taken
 * @returns the next transport identifier
 */
export function generateTransportId(ids: string[]): string {
  return generateId(AppScope.Transport, ids);
};

/**
 * Generate the next supply identifier.
 *
 * @param ids identifiers already taken
 * @returns the next supply identifier
 */
export function generateSupplyId(ids: string[]): string {
  return generateId(AppScope.Supply, ids);
};

/**
 * Generate the next map identifier.
 *
 * @param ids identifiers already taken
 * @returns the next map identifier
 */
export function generateMapId(ids: string[]): string {
  return generateId(AppScope.Map, ids);
};

/**
 * Generate the next terrain identifier.
 *
 * @param ids identifiers already taken
 * @returns the next terrain identifier
 */
export function generateTerrainId(ids: string[]): string {
  return generateId(AppScope.Terrain, ids);
};

/**
 * Generate the next game identifier.
 *
 * @param ids identifiers already taken
 * @returns the next game identifier
 */
export function generateGameId(ids: string[]): string {
  return generateId(AppScope.Game, ids);
};

/**
 * Generate the next player identifier.
 *
 * @param ids identifiers already taken
 * @returns the next player identifier
 */
export function generatePlayerId(ids: string[]): string {
  return generateId(AppScope.Player, ids);
};

/**
 * Generate the next outpost identifier.
 *
 * @param ids identifiers already taken
 * @returns the next outpost identifier
 */
export function generateOutpostId(ids: string[]): string {
  return generateId(AppScope.Outpost, ids);
};

/**
 * Generate the next deploy identifier.
 *
 * @param ids identifiers already taken
 * @returns the next deploy identifier
 */
export function generateDeployId(ids: string[]): string {
  return generateId(AppScope.Deploy, ids);
};

/**
 * Generate the next capture identifier.
 *
 * @param ids identifiers already taken
 * @returns the next capture identifier
 */
export function generateCaptureId(ids: string[]): string {
  return generateId(AppScope.Capture, ids);
};

/**
 * Generate the next stealth identifier.
 *
 * @param ids identifiers already taken
 * @returns the next stealth identifier
 */
export function generateStealthId(ids: string[]): string {
  return generateId(AppScope.Stealth, ids);
};

/**
 * Generate the next team identifier.
 *
 * @param ids identifiers already taken
 * @returns the next team identifier
 */
export function generateTeamId(ids: string[]): string {
  return generateId(AppScope.Team, ids);
};

/**
 * Generate the next win identifier.
 *
 * @param ids identifiers already taken
 * @returns the next win identifier
 */
export function generateWinId(ids: string[]): string {
  return generateId(AppScope.Win, ids);
};
