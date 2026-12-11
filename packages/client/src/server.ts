import type { GameObject, OutpostObject, PlayerObject, TerrainObject, UnitObject } from "@tac-tics/api-aw";

/**
 * Everything the board of a game shows: the game, its players, outposts and units, and the static terrain of its map.
 */
export type GameState = {
  game: GameObject;
  players: PlayerObject[];
  terrain: TerrainObject[];
  outposts: OutpostObject[];
  units: UnitObject[];
};

/**
 * Load everything the board of a game shows from the server, in bulk: the game, its players, its outposts and its units all at once, then the terrain of its map.
 * That is two round trips, whatever the size of the map, and a response that is not OK throws an error.
 *
 * @param server the root of the server's API, such as `http://localhost:3000`, or `""` for the page's own
 * @param gameId the id of the game
 * @returns the game, its players, outposts and units, and the terrain of its map
 */
export async function loadGameFromServer(server: string, gameId: string): Promise<GameState> {
  const root = `${server}/game/${encodeURIComponent(gameId)}`;
  const [game, players, outposts, units] = await Promise.all([
    fetchJson<GameObject>(root),
    fetchJson<PlayerObject[]>(`${root}/player`),
    fetchJson<OutpostObject[]>(`${root}/outpost`),
    fetchJson<UnitObject[]>(`${root}/unit`),
  ]);
  const terrain = await fetchJson<TerrainObject[]>(`${server}/map/${encodeURIComponent(game.mapId)}/terrain`);
  return { game, players, terrain, outposts, units };
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`GET ${url} answered ${response.status}`);
  }
  return (await response.json()) as T;
}
