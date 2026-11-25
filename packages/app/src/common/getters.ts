import {
  type DefinitionKey,
  type MapOutpostDefinition,
  type MapUnitDefinition,
  type MovementDefinition,
  type OffenseDefinition,
  type OutpostObject,
  type PlayerObject,
  type Position,
  type TerrainObject,
  type UnitObject,
} from "@tac-tics/api";
import { sameKey } from "./validators";

/**
 * Get the damage value for a given offense definition against a target unit.
 * 
 * @param definition offense that contains all target damage mappings
 * @param target unit to apply the offense damage against
 * @returns the base attack damage, or `undefined` if the offense cannot damage the target
 */
export function getAttackDamage(definition: OffenseDefinition, target: UnitObject): number | undefined {
    return definition.damage.find(({ unit: victim }) => sameKey(victim, target.definition))?.damage;
};

/**
 * Get the move fuel cost for a given movement definition against a target terrain.
 * 
 * @param definition movement that contains all target fuel mappings
 * @param target terrain to apply the movement cost against
 * @returns the base move fuel cost, or `undefined` if the unit cannot move to the given terrain
 */
export function getMoveCost(definition: MovementDefinition, target: TerrainObject | OutpostObject): number | undefined {
  return definition.cost.find(({ terrain }: { terrain: typeof target.definition }) => sameKey(terrain, target.definition))?.cost;
};

/**
 * Get the unit standing at a position from a list of units.
 * Only the position is compared, so the list should hold the units of a single game. A unit loaded in a transporter is at the off-map position, which no square has.
 * 
 * @param units units to look through
 * @param position square to look at
 * @returns the first unit at the position, or `undefined` if the square is empty
 */
export function getUnitAtPosition(units: UnitObject[], position: Position): UnitObject | undefined {
  return units.find(({ position: { x, y } }) => x === position.x && y === position.y);
};

/**
 * Get the player whose order matches a turn from a list of players.
 * Only the order is compared, so the list should hold the players of a single game.
 *
 * @param players players to look through
 * @param turn order of the player taking the turn
 * @returns the first player with the order, or `undefined` if no player has it
 */
export function getPlayerFromTurn(players: PlayerObject[], turn: number): PlayerObject | undefined {
  return players.find(({ order }) => order === turn);
};

/**
 * Get the player definitions that hold the outposts and units of a map, each once, in the order they first hold one.
 * An outpost nobody holds names no player, so it adds none.
 *
 * @param placements outposts and units of a map definition
 * @returns the keys of the players of the map, in the order of their turns
 */
export function getPlayersFromMap(placements: (MapOutpostDefinition | MapUnitDefinition)[]): DefinitionKey[] {
  return placements.reduce<DefinitionKey[]>((players, { player }) => (player && !players.some((key) => sameKey(key, player)) ? [...players, { ...player }] : players), []);
};
