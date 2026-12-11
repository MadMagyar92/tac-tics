# @tac-tics/client

The browser UI of tac-tics: native web components, with no framework, that draw a game from the server's API. The text UI, `renderTerrain`, lives here too.

## Running it

```sh
npm start
```

This builds the server and the client, then serves the API, with the UI under it at <http://localhost:3000/ui/>. Changes live in the server's memory only, as they always do.

- `PORT` changes the port, and `APP_CONFIG` the app config, `packages/config/app.config.json` by default.
- `/ui/?game=<gameId>` shows another game.
- `/ui/sprites.html` shows every sprite, and `?size=<pixels>` zooms in on them.

## Components

| Element | What it is |
|---|---|
| `<tac-game game-id="…" server="…">` | A game, which loads all it shows in bulk and holds a `<tac-square>` for each position of its map. Its header shows the day and the players, the one whose turn it is in bold, and clicking a square describes what is on it below the grid. `server` is the root of the API, the page's own by default |
| `<tac-square>` | One square of the grid. It points to its children, the `<tac-terrain>` or `<tac-outpost>` at its position and the `<tac-unit>` on it, with `getGround()` and `getUnit()` |
| `<tac-terrain>` | A square of static terrain. Roads, bridges and rivers are drawn toward the neighbors they join |
| `<tac-outpost>` | An outpost, in the color of the player who holds it, or grey |
| `<tac-unit>` | A unit, as a badge in its player's color, with its health in tenths once it is damaged, and dimmed once it has acted |
| `<tac-gallery>` | Every sprite, made up from objects no server holds |

`<tac-game>` loads a game in two rounds of `GET`s: `/game/{gameId}`, `/game/{gameId}/player`, `/game/{gameId}/outpost` and `/game/{gameId}/unit` all at once, then `/map/{mapId}/terrain`. A response that comes back after a newer load has begun is dropped.

## Sprites

`src/sprite.ts` draws every sprite as SVG pixel art, 16 units square, by the name of each definition. They are placeholders of our own: to use other art, return it from `getTerrainSprite`, `getOutpostSprite` and `getUnitSprite`, such as an `<image href="…">` in the same `<svg>`, and every component picks it up.
