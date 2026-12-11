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
- An action of a unit is carried out after the move along its path, so its `GET` and `POST` return both results, `{ move, action }`, with `move` left out when the unit acts where it stands. Listing returns `[{ action }, …]`.

`name` is the name of the action, e.g. `"attack"`, and the rest of the result, or of `action` for an action of a unit, is what the table below lists.

| URI | Result | Listable |
|---|---|---|
| `/action/new-map/{map}` | `{ map, terrain }`; an existing map comes back with `terrain: []` | — |
| `/map/{mapId}/action/new-game/{game}` | `{ game, players, outposts, deploys, units, moves, attacks, transports, supplies }`; each outpost whose definition deploys units gets a deploy | — |
| `/game/{gameId}/action/end-turn` | `{ game, units }`: the next turn, and the units of the next player, ready again. A `POST` then carries out add-funds, `{ player }`, repair-all, `{ player, units, moves, attacks }`, and supply-all, `{ moves, attacks }`: what [the start of their turn](#the-start-of-a-turn) changes. A `GET` previews only the end of the turn | — |
| `/game/{gameId}/action/resign` | `{ game, player, units, outposts }`: the player who has the turn leaves the game, with their `units`, and the move, attacks, capture, supply and transport of each; their `outposts` are left to no player. A `POST` then carries out end-turn on `game`, and the start of the next player's turn after it, as end-turn's `POST` does. A `GET` previews only the resignation. The last player of a game cannot resign | — |
| `/game/{gameId}/outpost/{outpostId}/action/deploy/{unit}` | `{ player, unit, move, attacks, transport, supply }`; only a unit the outpost's deploy allows: a factory deploys ground units, an airport air units, a port naval units, and a city or HQ nothing. The unit is deployed as moved and acted, so it can neither move nor act until its player's next turn | — |
| `/game/{gameId}/unit/{unitId}/action/attack/{targetId}[/{pathId}/…]` | `{ unit, target, attack, counterAttack }`; the target loses the attack's damage × attacker health / 100 × (1 − defense stars × target health / 1000), rounded down, with no defense stars for a unit whose definition sets `ignoreDefense`, as the air units' do. A target that survives an attack of range 1 counterattacks with its first weapon that can damage the unit, reaches it and has a round left: `counterAttack` is that weapon, with the round spent, and the unit loses its damage, worked out the same way from the health the target has left. A destroyed unit, the target or the attacker, takes its capture with it | target |
| `/game/{gameId}/unit/{unitId}/action/capture[/{pathId}/…]` | `{ unit, target, capture }`: the outpost under the unit, where its path leaves it, and the unit's capture of it; at 0 capture health the outpost changes hands and the capture is deleted | — |
| `/game/{gameId}/unit/{unitId}/action/join[/{pathId}/…]` | `{ unit, target, move, attacks }`: the unit, joined into the damaged ally of its kind its path ends on, and deleted with its move and attacks, and the ally, as acted, with the health of both, and its move and attacks, with the fuel and ammo of both, each never past full. The fuel joined is what the path left. Neither may hold units in its transport | — |
| `/game/{gameId}/unit/{unitId}/action/load[/{pathId}/…]` | `{ unit, target, transport }`: the unit, off the map, as acted, the transporter its path ends on, as it was, and its transport, holding the unit. The transporter must be an ally whose transport allows the unit and has room | — |
| `/game/{gameId}/unit/{transporterId}/action/transport/{unitId}/{terrainId}[/{pathId}/…]` | `{ unit, target, transport }`: the transporter, as acted, and the unit, unloaded onto the terrain next to where the transporter's path leaves it, as moved and acted | unit, terrain |
| `/game/{gameId}/unit/{unitId}/action/supply[/{pathId}/…]` | `{ unit, moves, attacks }`: the unit, as acted, and the units of the player beside where its path leaves it that its supply allows, refilled with fuel and ammo | — |
| `/game/{gameId}/unit/{unitId}/action/wait[/{pathId}/…]` | `{ unit }`: the unit, as acted, without acting | — |

- `{map}`, `{game}` and `{unit}` are definition names: `/action/new-map/spann-island`, `/map/map-1/action/new-game/2-player`, `…/action/deploy/infantry`.
- Each action of a unit ends with its path: terrain ids the unit moves through, each in turn, before it acts. The move is planned first, then the action on the unit where the move leaves it, and neither is saved unless both can be carried out. Left off, the unit acts where it stands. Otherwise `move` is the result of the move, `{ name, unit, move, interrupted, capture }`, where `capture` is the capture the unit gave up by leaving its outpost, deleted.
- A unit that has acted cannot move or act again until its player's next turn, and only the player whose turn it is can act with their units. There is no move route: a unit that moves without acting waits.
- Only a join or a load can end its path on another unit: the ally it joins, or the transporter it loads the unit into, as a capture captures the outpost its path ends on. Every other action of a unit is refused at the end of a path onto a unit.
- A path is never listed. Listing a transport gives all units the transporter holds onto all squares next to it, or all squares for one unit: `…/action/transport/{unitId}`.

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
