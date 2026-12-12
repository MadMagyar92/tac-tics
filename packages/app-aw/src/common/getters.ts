import { type BaseObject, type Position } from "@tac-tics/api";
import type {
  MoveDefinition,
  OutpostObject,
  PlayerObject,
  TerrainObject,
  UnitObject,
  UnitReferenceId,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";

/**
 * Get the move fuel cost for a given move definition against a target terrain.
 * 
 * @param definition move that contains all target fuel mappings
 * @param target terrain to apply the move cost against
 * @returns the base move fuel cost, or `undefined` if the unit cannot move to the given terrain
 */
export function getMoveCost(definition: MoveDefinition, target: TerrainObject | OutpostObject): number | undefined {
  return definition.cost.find(({ terrain }: { terrain: typeof target.definition }) => sameKey(terrain, target.definition))?.cost;
};

/**
 * Get the unit standing at a position from a list of units.
 * Only the position is compared, so the list should hold the units of a single game. A unit transported by a transporter is at the off-map position, which no square has.
 * 
 * @param units units to look through
 * @param position square to look at
 * @returns the first unit at the position, or `undefined` if the square is empty
 */
export function getUnitAtPosition(units: UnitObject[], position: Position): UnitObject | undefined {
  return units.find((unit) => samePosition(unit.position, position));
};


/**
 * Get the objects of the units from a list, keeping only the first of each, by its id and the id of its unit.
 * Only the ids are compared, so the list should hold the objects of a single game and scope, such as the moves a supply filled up.
 *
 * @param objects objects of units to look through, in order
 * @returns the first of each object, in the order of the list
 */
export function getUniqueFromObjects<O extends BaseObject<UnitReferenceId>>(objects: O[]): O[] {
  const unique = new Map<string, O>();
  for (const object of objects) {
    const key = `${object.identifier.unitId}:${object.identifier.id}`;
    if (!unique.has(key)) {
      unique.set(key, object);
    }
  }
  return [...unique.values()];
};

/**
 * Get the id of the player who wins a game, from the players a win condition checks, each flagged whether it defeats them.
 * A game is won once a single player is left undefeated, so players with more than one, or none, left undefeated have no winner.
 *
 * @param players players of the game not defeated before the win condition, each flagged whether it defeats them
 * @returns the id of the only player left undefeated, or `undefined` if there is not exactly one
 */
export function getWinnerIdFromPlayers(players: PlayerObject[]): string | undefined {
  const remaining = players.filter(({ defeated }) => !defeated);
  return remaining.length === 1 ? remaining[0].identifier.id : undefined;
};
