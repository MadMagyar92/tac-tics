import { type BaseObject, type Position } from "@tac-tics/api";
import type {
  MoveDefinition,
  OutpostObject,
  TeamObject,
  TerrainObject,
  UnitObject,
  UnitReferenceId,
  WinObject,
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
 * Get the ids of the players on the team of a player, the player among them, from the teams of a game.
 * A player on no team, as every player of a free-for-all is, is on a team of their own, so the list should hold the teams of a single game.
 *
 * @param teams teams of the game, none in a free-for-all
 * @param playerId id of the player whose team it is
 * @returns the ids of the players on the player's team, or only the player's if they are on none
 */
export function getTeammateIdsFromTeams(teams: TeamObject[], playerId: string): string[] {
  return teams.find(({ playerIds }) => playerIds.includes(playerId))?.playerIds ?? [playerId];
};

/**
 * Get the winner of a game from the players left on it, once they are all teammates: the team they are on, which shares the win with its defeated players, or the only player left in a free-for-all.
 * Players left on more than one team, or none left at all, have no winner yet.
 *
 * @param teams teams of the game, none in a free-for-all
 * @param playerIds ids of the players left undefeated
 * @returns the team or the player who wins, or `undefined` if there is no winner
 */
export function getWinnerFromTeams(teams: TeamObject[], playerIds: string[]): Pick<WinObject, "playerId" | "teamId"> | undefined {
  const [playerId] = playerIds;
  if (playerId === undefined || !playerIds.every((id) => getTeammateIdsFromTeams(teams, playerId).includes(id))) {
    return undefined;
  }
  const team = teams.find((other) => other.playerIds.includes(playerId));
  return { playerId: team ? undefined : playerId, teamId: team?.identifier.id };
};
