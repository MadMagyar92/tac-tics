import type { GameObject, OutpostObject, PlayerObject, TeamObject, TerrainObject, UnitObject, WinObject } from "@tac-tics/api-aw";

/**
 * Everything the board of a game shows: the game, its players and their teams, outposts and units, the static terrain of its map, and its win, once it is over.
 */
export type GameState = {
  game: GameObject;
  players: PlayerObject[];
  teams: TeamObject[];
  terrain: TerrainObject[];
  outposts: OutpostObject[];
  units: UnitObject[];
  win: WinObject | undefined;
};

/**
 * Load everything the board of a game shows from the server, in bulk: the game, its players, its teams, its outposts, its units and its wins all at once, then the terrain of its map.
 * That is two round trips, whatever the size of the map, and a response that is not OK throws an error.
 *
 * @param server the root of the server's API, such as `http://localhost:3000`, or `""` for the page's own
 * @param gameId the id of the game
 * @returns the game, its players, teams, outposts and units, the terrain of its map, and the win the game names, if it is over
 */
export async function loadGameFromServer(server: string, gameId: string): Promise<GameState> {
  const root = `${server}/game/${encodeURIComponent(gameId)}`;
  const [game, players, teams, outposts, units, wins] = await Promise.all([
    fetchJson<GameObject>(root),
    fetchJson<PlayerObject[]>(`${root}/player`),
    fetchJson<TeamObject[]>(`${root}/team`),
    fetchJson<OutpostObject[]>(`${root}/outpost`),
    fetchJson<UnitObject[]>(`${root}/unit`),
    fetchJson<WinObject[]>(`${root}/win`),
  ]);
  const terrain = await fetchJson<TerrainObject[]>(`${server}/map/${encodeURIComponent(game.mapId)}/terrain`);
  return { game, players, teams, terrain, outposts, units, win: wins.find(({ identifier }) => identifier.id === game.winId) };
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`GET ${url} answered ${response.status}`);
  }
  return (await response.json()) as T;
}
