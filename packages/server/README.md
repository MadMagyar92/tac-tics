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

### Games

| URI | Returns |
|---|---|
| `/game` | all games |
| `/game/{gameId}` | one game |

### Players

| URI | Returns |
|---|---|
| `/game/{gameId}/player` | all players of the game |
| `/game/{gameId}/player/{playerId}` | one player of the game |

### Outposts

| URI | Returns |
|---|---|
| `/game/{gameId}/outpost` | all outposts of the game |
| `/game/{gameId}/outpost/{outpostId}` | one outpost of the game |

#### Deploys

| URI | Returns |
|---|---|
| `/game/{gameId}/outpost/{outpostId}/deploy` | the deploy of the outpost, in a list, empty if the outpost deploys no units |
| `/game/{gameId}/outpost/{outpostId}/deploy/{deployId}` | the deploy of the outpost |

### Units

| URI | Returns |
|---|---|
| `/game/{gameId}/unit` | all units of the game |
| `/game/{gameId}/unit/{unitId}` | one unit of the game |

#### Moves

| URI | Returns |
|---|---|
| `/game/{gameId}/unit/{unitId}/move` | the move of the unit, in a list |
| `/game/{gameId}/unit/{unitId}/move/{moveId}` | the move of the unit |

#### Attacks

| URI | Returns |
|---|---|
| `/game/{gameId}/unit/{unitId}/attack` | all attacks of the unit |
| `/game/{gameId}/unit/{unitId}/attack/{attackId}` | one attack of the unit |

#### Transports

| URI | Returns |
|---|---|
| `/game/{gameId}/unit/{unitId}/transport` | the transport of the unit, in a list, empty if it has none |
| `/game/{gameId}/unit/{unitId}/transport/{transportId}` | the transport of the unit |

#### Captures

| URI | Returns |
|---|---|
| `/game/{gameId}/unit/{unitId}/capture` | the unit's capture of the outpost under it, in a list, empty if it is capturing none |
| `/game/{gameId}/unit/{unitId}/capture/{captureId}` | the unit's capture of the outpost under it |

#### Supplies

| URI | Returns |
|---|---|
| `/game/{gameId}/unit/{unitId}/supply` | the supply of the unit, in a list, empty if it supplies no units |
| `/game/{gameId}/unit/{unitId}/supply/{supplyId}` | the supply of the unit |

#### Stealths

| URI | Returns |
|---|---|
| `/game/{gameId}/unit/{unitId}/stealth` | the stealth of the unit, in a list, empty unless it is in stealth, such as a dived sub |
| `/game/{gameId}/unit/{unitId}/stealth/{stealthId}` | the stealth of the unit, which holds nothing but its identifier and its definition |

### Maps

| URI | Returns |
|---|---|
| `/map` | all maps |
| `/map/{mapId}` | one map |

#### Terrain

| URI | Returns |
|---|---|
| `/map/{mapId}/terrain` | all static terrain of the map |
| `/map/{mapId}/terrain/{terrainId}` | one square of static terrain of the map |

The squares of a game are the terrain of its map plus the outposts of the game.

## Actions

Actions are under `a` of the object they act on; server actions are under `/a`. Arguments are the path segments after the action, in order.

- `GET` previews the action and returns its result, `{ name, … }`. Nothing changes.
- `GET` with trailing arguments left off (where marked *listable*) returns `[{ name, … }, …]`, one result for each option that can be carried out.
- `POST` carries the action out and returns its result, `{ name, … }`. Ending a turn also starts the next one, so its `POST` returns the results of each action it carries out, in order: `[end-turn, spend-fuel, add-funds, repair-all, supply-all]`. A new game starts the first turn of its first player the same way, and returns `[new-game, spend-fuel, add-funds, repair-all, supply-all]`. Resigning is followed by the end of the turn, and returns `[resign, end-turn, spend-fuel, add-funds, repair-all, supply-all]`.
- An action of a unit is carried out after the move along its path, so its `GET` and `POST` return both results, `{ move, action }`, with `move` left out when the unit acts where it stands. Listing returns `[{ action }, …]`.

`name` is the name of the action, e.g. `"attack"`, and the rest of the result, or of `action` for an action of a unit, is what the table below lists.

| URI | Result | Listable |
|---|---|---|
| `/a/new-map/{map}` | `{ map, terrain }`; an existing map comes back with `terrain: []` | — |
| `/map/{mapId}/a/new-game/{game}` | `{ game, players, outposts, deploys, units, moves, attacks, transports, supplies }`; each outpost whose definition deploys units gets a deploy. A `POST` then carries out spend-fuel, add-funds, repair-all and supply-all for the first player: [the start of their first turn](#the-start-of-a-turn). A `GET` previews only the new game | — |
| `/game/{gameId}/a/end-turn` | `{ game, units }`: the next turn, and the units of the next player, ready again. A `POST` then carries out spend-fuel, `{ moves, destroyed }`, add-funds, `{ player }`, repair-all, `{ player, units, moves, attacks }`, and supply-all, `{ moves, attacks }`: what [the start of their turn](#the-start-of-a-turn) changes. A `GET` previews only the end of the turn | — |
| `/game/{gameId}/a/resign` | `{ game, player, units, outposts }`: the player who has the turn leaves the game, with their `units`, and the move, attacks, capture, supply and transport of each; their `outposts` are left to no player. A `POST` then carries out end-turn on `game`, and the start of the next player's turn after it, as end-turn's `POST` does. A `GET` previews only the resignation. The last player of a game cannot resign | — |
| `/game/{gameId}/outpost/{outpostId}/a/deploy/{unit}` | `{ player, unit, move, attacks, transport, supply }`; only a unit the outpost's deploy allows: a factory deploys ground units, an airport air units, a port naval units, and a city or HQ nothing. The unit is deployed as moved and acted, so it can neither move nor act until its player's next turn | — |
| `/game/{gameId}/unit/{unitId}/a/attack/{targetId}[/{pathId}/…]` | `{ unit, target, attack, counterAttack }`; the target loses the attack's damage × attacker health / 100 × (1 − defense stars × target health / 1000), rounded down, with no defense stars for a unit whose definition sets `ignoreDefense`, as the air units' do. A target that survives an attack of range 1 counterattacks with its first weapon that can damage the unit, reaches it and has a round left: `counterAttack` is that weapon, with the round spent, and the unit loses its damage, worked out the same way from the health the target has left. A destroyed unit, the target or the attacker, takes its capture with it. A target in stealth can only be attacked, found or listed when a unit of the attacker's player is already next to it | target |
| `/game/{gameId}/unit/{unitId}/a/capture[/{pathId}/…]` | `{ unit, target, capture }`: the outpost under the unit, where its path leaves it, and the unit's capture of it; at 0 capture health the outpost changes hands and the capture is deleted | — |
| `/game/{gameId}/unit/{transporterId}/a/transport/{unitId}/{terrainId}[/{pathId}/…]` | `{ unit, target, transport }`: the transporter, as acted, and the unit, unloaded onto the terrain next to where the transporter's path leaves it, as moved and acted | unit, terrain |
| `/game/{gameId}/unit/{unitId}/a/supply[/{pathId}/…]` | `{ unit, moves, attacks }`: the unit, as acted, and the units of the player beside where its path leaves it that its supply allows, refilled with fuel and ammo | — |
| `/game/{gameId}/unit/{unitId}/a/stealth[/{pathId}/…]` | `{ unit, stealth }`: the unit, as acted, taken into stealth with a new `stealth` of the stealth definition its definition names, such as a sub that dives, or taken out of it, its `stealth` deleted, such as a dived sub that surfaces | — |
| `/game/{gameId}/unit/{unitId}/a/move[/{pathId}/…]` | The action the square the path ends on implies, named by `action.name`. On an empty square, or where the unit stands, a `wait`, `{ unit }`: the unit, as acted, without acting. On a damaged ally of its kind, a `join`, `{ unit, target, move, attacks }`: the unit, joined into the ally and deleted with its move and attacks, and the ally, as acted, with the health of both, and its move and attacks, with the fuel and ammo of both, each never past full. The fuel joined is what the path left, and neither may hold units in its transport. On any other ally, a `load`, `{ unit, target, transport }`: the unit, off the map, as acted, the transporter, as it was, and its transport, holding the unit. The transporter's transport must allow the unit and have room | — |

- `{map}`, `{game}` and `{unit}` are definition names: `/a/new-map/spann-island`, `/map/map-1/a/new-game/2-player`, `…/a/deploy/infantry`.
- Each action of a unit ends with its path: terrain ids the unit moves through, each in turn, before it acts. The move is planned first, then the action on the unit where the move leaves it, and neither is saved unless both can be carried out. Left off, the unit acts where it stands. Otherwise `move` is the result of the move, `{ name, unit, move, interrupted, capture }`, where `capture` is the capture the unit gave up by leaving its outpost, deleted.
- A unit that has acted cannot move or act again until its player's next turn, and only the player whose turn it is can act with their units. A unit that moves without acting waits, through the move route.
- Only the move route can end its path on another unit: it joins the unit into the ally of its kind there, or loads it into the transporter there, as a capture captures the outpost its path ends on. Every other action of a unit is refused at the end of a path onto a unit.
- A unit in stealth can only be seen by the players with a unit next to it, as the units are saved before the action. Any other player cannot attack it, and a move of theirs into it is interrupted on the square before it: the action of the unit becomes a wait there, with the move saved, or is refused if the move stops on another unit's square.
- A path is never listed. Listing a transport gives all units the transporter holds onto all squares next to it, or all squares for one unit: `…/a/transport/{unitId}`.

### The start of a turn

Ending a turn starts the turn of the next player, and a new game the first turn of its first player. Only that player and their units change, in this order:

1. **Ready:** each of their units can move and act again. End-turn does this as it hands the turn over, and the units of a new game start ready.
2. **Fuel:** spend-fuel, right after, with no route of its own: each of their units on the map spends the daily fuel of its definition, its `fuelDaily`, such as 2 for a copter, 5 for a fighter or a bomber and 1 for a ship, or the `cost` of the definition of its stealth while it is in stealth, such as 5 for a dived sub, never below none. A unit whose move definition sets `destroyedWithoutFuel`, as the air and sea moves do, is destroyed once it has none, with everything it holds: it crashes or sinks before its outpost or an APC can refill it. A unit a transporter holds spends nothing.
3. **Funds:** add-funds, right after spend-fuel, also with no route of its own: the player gets 1000 for each outpost they hold, never past the funds max of their definition, before any repair is paid for.
4. **Repair:** repair-all, right after add-funds, also with no route of its own: each of their units on an outpost they hold whose repair allows the unit, such as a fighter on an airport or a tank on a city, is refilled with fuel and ammo for free. It is also repaired by 20 health, never past full, for a tenth of its cost per 10 health or part of it, or by 10 when the funds only cover that, as far as the funds go, in the order the units are held. Cities and HQs repair and refill the ground units a factory deploys, though they deploy nothing.
5. **Supply:** supply-all, right after repair-all, also with no route of its own: each of their units with a supply, such as an APC, supplies the units beside it as the supply action would. It is not the unit's action, so the unit can still move and act.

## Errors

The body is `{ "error": "…" }`.

| Status | When |
|---|---|
| `400` | an argument is missing (on a `POST`, or one that is not listable) |
| `404` | an id is not found, or a `GET` action cannot be carried out |
| `409` | a `POST` action cannot be carried out |
