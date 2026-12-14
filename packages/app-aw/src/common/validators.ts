import type { Position } from "@tac-tics/api";
import {
  AppScope,
  type GameObject,
  type OutpostObject,
  type PlayerObject,
  type TerrainObject,
  type TransportObject,
  type UnitObject,
} from "@tac-tics/api-aw";

/**
 * Check if a square is in a game: an outpost of the game, or static terrain of the map the game is played on.
 * An outpost is compared by its game, and static terrain by its map, so an outpost of another game on the same map is not in the game.
 *
 * @param game game with its id and the id of its map
 * @param target square with its definition and identifier
 * @returns `true` if the square is in the game, `false` otherwise
 */
export function sameGame(game: GameObject, target: TerrainObject | OutpostObject): boolean {
  return isOutpost(target) ? target.identifier.gameId === game.identifier.id : target.identifier.mapId === game.mapId;
};

function isOutpost(terrain: TerrainObject | OutpostObject): terrain is OutpostObject {
  return terrain.definition.scope === AppScope.Outpost;
};

/**
 * Check if a target terrain is within a single tile move range of a unit.
 * 
 * @param unit mover with its position
 * @param target terrain with its position
 * @returns `true` if the target is within the move range, `false` otherwise
 */
export function inMoveRange(unit: UnitObject, target: TerrainObject | OutpostObject): boolean {
  const distance = Math.abs(unit.position.x - target.position.x) + Math.abs(unit.position.y - target.position.y);
  return distance === 1;
}

/**
 * Check if a unit is transported by any transporter, by the ids of the units every transport in a list holds.
 * Only the ids are compared, so the list should hold the transports of a single game.
 *
 * @param transports transports to look through for the unit
 * @param unitId id of the unit that may be transported
 * @returns `true` if a transport in the list holds the unit, `false` otherwise
 */
export function isTransported(transports: TransportObject[], unitId: string): boolean {
  return transports.flatMap(({ unitIds }) => unitIds).includes(unitId);
};

/**
 * Check if it is the turn of a player, by the order of the player among the players of a game.
 * Only the ids are compared, so the list should hold the players of a single game.
 *
 * @param players players to look through for the player
 * @param playerId id of the player whose turn it may be
 * @param playerTurn order of the player whose turn it is
 * @returns `true` if a player in the list has the id and the order of the turn, `false` otherwise
 */
export function isPlayerTurn(players: PlayerObject[], playerId: string, playerTurn: number): boolean {
  return players.some(({ identifier, order }) => identifier.id === playerId && order === playerTurn);
};

/**
 * Check if a team can see a unit: any unit of the team, any unit that is not in stealth, and a unit in stealth next to one of the team's units.
 * Only the positions of the units given are compared, so they should be the units of a single game as they are saved, and teammates share what they see.
 *
 * @param target unit that may be seen, with its player, stealth and position
 * @param playerIds ids of the players on the team who may see it
 * @param units units to look through for one of the team's next to it
 * @returns `true` if the team can see the unit, `false` otherwise
 */
export function isVisibleTo(target: UnitObject, playerIds: string[], units: UnitObject[]): boolean {
  return playerIds.includes(target.playerId) || !target.stealthId || units.some((unit) => playerIds.includes(unit.playerId) && isNextTo(unit.position, target.position));
};

function isNextTo(a: Position, b: Position): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
};
