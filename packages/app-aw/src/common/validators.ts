import {
  AppScope,
  type GameObject,
  type OutpostObject,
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
 * Check if a unit is loaded in any transporter, by the ids of the units every transport in a list holds.
 * Only the ids are compared, so the list should hold the transports of a single game.
 *
 * @param transports transports to look through for the unit
 * @param unitId id of the unit that may be loaded
 * @returns `true` if a transport in the list holds the unit, `false` otherwise
 */
export function isLoaded(transports: TransportObject[], unitId: string): boolean {
  return transports.flatMap(({ unitIds }) => unitIds).includes(unitId);
};

