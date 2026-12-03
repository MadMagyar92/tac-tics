# @tac-tics/server

HTTP API for tac-tics. Responses are JSON. Changes live in the server's memory only: the object files are never written.

## Definitions

`GET` only.

| URI | Returns |
|---|---|
| `/definition` | all scopes, e.g. `["attack", "capture", …, "unit"]` |
| `/definition/{scope}` | all definitions of the scope |
| `/definition/{scope}/{name}` | one definition, e.g. `/definition/unit/tank` |

An object's `definition` key (`{ scope, name }`) is the path to its definition.

## Objects

`GET` only. Leaving off the last id lists all objects under the parent.

| URI | Returns |
|---|---|
| `/game[/{gameId}]` | all games, or one |
| `/game/{gameId}/player[/{playerId}]` | all players of the game, or one |
| `/game/{gameId}/outpost[/{outpostId}]` | all outposts of the game, or one |
| `/game/{gameId}/outpost/{outpostId}/deploy[/{deployId}]` | the deploy of the outpost, if it deploys units |
| `/game/{gameId}/unit[/{unitId}]` | all units of the game, or one |
| `/game/{gameId}/unit/{unitId}/move[/{moveId}]` | the move of the unit |
| `/game/{gameId}/unit/{unitId}/attack[/{attackId}]` | all attacks of the unit, or one |
| `/game/{gameId}/unit/{unitId}/transport[/{transportId}]` | the transport of the unit, if it has one |
| `/game/{gameId}/unit/{unitId}/capture[/{captureId}]` | the unit's capture of the outpost under it, if it is capturing one |
| `/game/{gameId}/unit/{unitId}/supply[/{supplyId}]` | the supply of the unit, if it supplies the units beside it |
| `/map[/{mapId}]` | all maps, or one |
| `/map/{mapId}/terrain[/{terrainId}]` | all static terrain of the map, or one square |

The squares of a game are the terrain of its map plus the outposts of the game.

## Actions

Actions are under `action` of the object they act on; server actions are under `/action`. Arguments are the path segments after the action, in order.

- `GET` previews the action and returns its result, `{ name, … }`. Nothing changes.
- `GET` with trailing arguments left off (where marked *listable*) returns `[{ name, … }, …]`, one result for each option that can be carried out.
- `POST` carries the action out and returns its result, `{ name, … }`. Ending a turn also starts the next one, so its `POST` returns the results of each action it carries out, in order: `[end-turn, add-funds, repair-all, supply-all]`. Resigning is followed by the end of the turn, and returns `[resign, end-turn, add-funds, repair-all, supply-all]`.

`name` is the name of the action, e.g. `"attack"`, and the rest of the result is what the table below lists.

| URI | Result | Listable |
|---|---|---|
| `/action/new-map/{map}` | `{ map, terrain }`; an existing map comes back with `terrain: []` | — |
| `/map/{mapId}/action/new-game/{game}` | `{ game, players, outposts, deploys, units, moves, attacks, transports, supplies }`; each outpost whose definition deploys units gets a deploy | — |
| `/game/{gameId}/action/end-turn` | `{ game, units }`: the next turn, and the units of the next player, ready again. A `POST` then carries out add-funds, `{ player }`, repair-all, `{ player, units, moves, attacks }`, and supply-all, `{ moves, attacks }`: what [the start of their turn](#the-start-of-a-turn) changes. A `GET` previews only the end of the turn | — |
| `/game/{gameId}/action/resign` | `{ game, player, units, outposts }`: the player who has the turn leaves the game, with their `units`, and the move, attacks, capture, supply and transport of each; their `outposts` are left to no player. A `POST` then carries out end-turn on `game`, and the start of the next player's turn after it, as end-turn's `POST` does. A `GET` previews only the resignation. The last player of a game cannot resign | — |
| `/game/{gameId}/outpost/{outpostId}/action/deploy/{unit}` | `{ player, unit, move, attacks, transport, supply }`; only a unit the outpost's deploy allows: a factory deploys ground units, an airport air units, a port naval units, and a city or HQ nothing | — |
| `/game/{gameId}/unit/{unitId}/action/attack/{targetId}` | `{ unit, target, attack, counterAttack }`; the target loses the attack's damage × attacker health / 100 × (1 − defense stars × target health / 1000), rounded down. A target that survives an attack of range 1 counterattacks with its first weapon that can damage the unit, reaches it and has a round left: `counterAttack` is that weapon, with the round spent, and the unit loses its damage, worked out the same way from the health the target has left. A destroyed unit, the target or the attacker, takes its capture with it | target |
| `/game/{gameId}/unit/{unitId}/action/capture` | `{ unit, target, capture }`: the outpost under the unit, and the unit's capture of it; at 0 capture health the outpost changes hands and the capture is deleted | — |
| `/game/{gameId}/unit/{unitId}/action/move/{terrainId}/…` | `{ unit, move, interrupted, transport, capture }`; `capture` is the one the unit gave up by leaving, deleted | terrain |
| `/game/{gameId}/unit/{transporterId}/action/transport/{unitId}/{terrainId}` | `{ unit, target, transport }` | unit, terrain |
| `/game/{gameId}/unit/{unitId}/action/supply` | `{ unit, moves, attacks }`: the unit, as acted, and the units of the player beside it that its supply allows, refilled with fuel and ammo. The unit can supply after moving, but not after acting | — |

- `{map}`, `{game}` and `{unit}` are definition names: `/action/new-map/spann-island`, `/map/map-1/action/new-game/2-player`, `…/action/deploy/infantry`.
- Move takes one or more terrain ids and moves through each in turn. Moving onto an ally transporter loads the unit into it; there is no load route.
- Listing a move gives all one-square moves. Listing a transport gives all units the transporter holds onto all squares, or all squares for one unit: `…/action/transport/{unitId}`.

### The start of a turn

Ending a turn starts the turn of the next player. Only that player and their units change, in this order:

1. **Ready:** each of their units can move and act again. End-turn does this as it hands the turn over.
2. **Funds:** add-funds, right after, with no route of its own: the player gets 1000 for each outpost they hold, before any repair is paid for.
3. **Repair:** repair-all, right after add-funds, also with no route of its own: each of their units on an outpost they hold whose deploy allows the unit, such as a fighter on an airport, is refilled with fuel and ammo for free. It is also repaired by 20 health, never past full, for a tenth of its cost per 10 health or part of it, or by 10 when the funds only cover that, as far as the funds go, in the order the units are held. Cities and HQs deploy nothing, so they repair nothing.
4. **Supply:** supply-all, right after repair-all, also with no route of its own: each of their units with a supply, such as an APC, supplies the units beside it as the supply action would. It is not the unit's action, so the unit can still move and act.

## Errors

The body is `{ "error": "…" }`.

| Status | When |
|---|---|
| `400` | an argument is missing (on a `POST`, or one that is not listable) |
| `404` | an id is not found, or a `GET` action cannot be carried out |
| `409` | a `POST` action cannot be carried out |
