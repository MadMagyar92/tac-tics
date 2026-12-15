# @tac-tics/server

HTTP API for tac-tics. Responses are JSON. Changes live in the server's memory until [save-game](#saving) writes those of a game to the object files, after each end of one of its turns, or [save-all](#saving) writes every one, on a shutdown.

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

### Teams

| URI | Returns |
|---|---|
| `/game/{gameId}/team` | all teams of the game, none in a free-for-all |
| `/game/{gameId}/team/{teamId}` | one team of the game: its `definition`, the most players it holds (`1-player`, `2-player` or `3-player`), and the `playerIds` of the players on it |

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

### Wins

| URI | Returns |
|---|---|
| `/game/{gameId}/win` | the win of the game, in a list, empty while the game goes on |
| `/game/{gameId}/win/{winId}` | the win of the game: its `definition`, the win condition met (`headquarters`, `units` or `turns`), the winner, the `playerId` of a free-for-all or the `teamId` of a game of teams, both left out for a draw, the `turn` the game ended on, and its `reason`, the name of the loss that met the win condition |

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

Actions are under `action` of the object they act on; server actions are under `/action`. Arguments are the path segments after the action, in order.

- `GET` previews the action and returns its result, `{ name, … }`. Nothing changes.
- `GET` with trailing arguments left off (where marked *listable*) returns `[{ name, … }, …]`, one result for each option that can be carried out.
- `POST` carries the action out and returns its result, `{ name, … }`. Ending a turn also starts the next one, so its `POST` returns the results of each action it carries out, in order: `[end-turn, start-turn, save-game]`. A new game starts the first turn of its first player the same way, and returns `[new-game, start-turn]`. Resigning is followed by the end of the turn, and returns `[resign, end-turn, start-turn, save-game]`. A shutdown returns `{ saveAll }`, the result of the save of all objects it carries out. A `GET` of any of them previews only the first.
- An action of a unit is carried out after the move along its path, so its `GET` and `POST` return both results, `{ move, action }`, with `move` left out when the unit acts where it stands. Listing returns `[{ action }, …]`.

`name` is the name of the action, e.g. `"attack"`, and the rest of the result, or of `action` for an action of a unit, is what the table below lists.

| URI | Result | Listable |
|---|---|---|
| `/action/new-map/{map}` | `{ map, terrain }` | — |
| `/action/shutdown` | `{ saveAll }`, the result of [save-all](#saving), which it carries out | — |
| `/map/{mapId}/action/new-game/{game}` | `{ game, players, teams, outposts, deploys, units, moves, attacks, transports, supplies }`, then [the start of a turn](#the-start-of-a-turn) | — |
| `/game/{gameId}/action/end-turn` | `{ game, units, loseTurns, endGame }`, with [the end of the game](#winning-and-losing) once the turns run out, then [the start of a turn](#the-start-of-a-turn) while the game goes on, then [save-game](#saving) | — |
| `/game/{gameId}/action/resign` | `{ game, player, units, outposts }`, then end-turn | — |
| `/game/{gameId}/outpost/{outpostId}/action/deploy/{unit}` | `{ player, unit, move, attacks, transport, supply }` | — |
| `/game/{gameId}/unit/{unitId}/action/attack/{targetId}[/{pathId}/…]` | `{ unit, target, attack, counterAttack, loseUnits, endGame }`, with [the end of the game](#winning-and-losing) when its defeat names a winner, then end-turn when it takes the player who has the turn and the game goes on | target |
| `/game/{gameId}/unit/{unitId}/action/capture[/{pathId}/…]` | `{ unit, target, capture, loseHeadquarters, endGame }`, with [the end of the game](#winning-and-losing) when its defeat, which never takes the capturer, names a winner | — |
| `/game/{gameId}/unit/{transporterId}/action/transport/{unitId}/{terrainId}[/{pathId}/…]` | `{ unit, target, transport }` | unit, terrain |
| `/game/{gameId}/unit/{unitId}/action/supply[/{pathId}/…]` | `{ unit, moves, attacks }` | — |
| `/game/{gameId}/unit/{unitId}/action/stealth[/{pathId}/…]` | `{ unit, stealth }` | — |
| `/game/{gameId}/unit/{unitId}/action/move[/{pathId}/…]` | a wait, `{ unit }`, a join, `{ unit, target, move, attacks }`, or a load, `{ unit, target, transport }` | — |

- `{map}`, `{game}` and `{unit}` are definition names: `/action/new-map/spann-island`, `/map/map-1/action/new-game/2-player`, `…/action/deploy/infantry`. The games `2-player`, `3-player` and `4-player` are free-for-alls, and `1-vs-2`, `1-vs-3`, `2-vs-2` and `2-vs-1-vs-1` are games of teams.
- Each action of a unit ends with its path: terrain ids the unit moves through, each in turn, before it acts. The move is planned first, then the action on the unit where the move leaves it, and neither is saved unless both can be carried out. Left off, the unit acts where it stands. Otherwise `move` is the result of the move, `{ name, unit, move, interrupted, capture }`, where `capture` is the capture the unit gave up by leaving its outpost, deleted.
- A unit that has acted cannot move or act again until its player's next turn, and only the player whose turn it is can act with their units. A unit that moves without acting waits, through the move route.
- Only the move route can end its path on another unit: it joins the unit into the ally of its kind there, or loads it into the transporter there, as a capture captures the outpost its path ends on. Every other action of a unit is refused at the end of a path onto a unit.
- A unit in stealth can only be seen by the players with a unit next to it, or a teammate with one, as the units are saved before the action. Only those players can attack it, and only with the units its stealth definition's `allowed` lists, the only units that counterattack it too. A move of any other player's into it is interrupted on the square before it: the action of the unit becomes a wait there, with the move saved, or is refused if the move stops on another unit's square.
- A path is never listed. Listing a transport gives all units the transporter holds onto all squares next to it, or all squares for one unit: `…/action/transport/{unitId}`.

### What each action does

- **new-map:** a map that already exists comes back with `terrain: []`.
- **shutdown:** carries out save-all, and changes nothing else, so it can always be carried out. Once its response is sent, the server stops, through the `onShutdown` option of `createApp`.
- **new-game:** each outpost whose definition deploys units gets a deploy. The game definition's `teams` names a team definition for each of its teams, whose `playersMax` is the most players the team holds. The players are dealt onto the teams by the order of their turns: the first player onto the first team, the second onto the second, and so on, starting over at the first team once each has one, and passing over a team once it is full. A team no player is dealt onto is left out, and a game with more players than its teams hold is refused. Turns keep the order of the players. A free-for-all names no team definitions, so its players are on no team.
- **resign:** the player who has the turn leaves the game with their units and everything each holds, and their outposts are left to no player. The last player of a game cannot resign.
- **deploy:** only a unit the outpost's deploy allows: a factory deploys ground units, an airport air units, a port naval units, and a city or HQ nothing. The unit can neither move nor act until its player's next turn, and a player cannot have more units than the game definition's `unitsMax`.
- **attack:** only a unit of a player on another team, or of another player in a free-for-all, can be attacked. The target loses the attack's damage × attacker health / 100 × (1 − defense stars × target health / 1000), rounded down, with no defense stars for a unit whose definition sets `ignoreDefense`. A target that survives an attack of range 1 counterattacks with its first weapon that can damage and reach the unit and has a round left, worked out the same way. A destroyed unit takes its capture with it.
- **capture:** the capture of the outpost under the unit, which neither the unit's player nor a teammate holds; at 0 capture health the outpost changes hands and the capture is deleted.
- **transport:** the transporter unloads the unit onto the terrain next to it, as moved and acted.
- **supply:** the units of the player next to the unit that its supply allows are refilled with fuel and ammo.
- **stealth:** the unit dives into stealth, with a new `stealth`, or surfaces from it, its `stealth` deleted.
- **move:** a path can pass through the units of teammates, but not end on them, nor pass through an enemy's. The square the path ends on picks the action. An empty square, or the unit's own, is a wait. A damaged ally of its kind is a join: health, fuel and ammo combined, each never past full, and neither may hold units. Any other ally is a load into its transport, which must allow the unit and have room.

The unit of each action of a unit is returned as acted.

### The start of a turn

Ending a turn starts the turn of the next player, and a new game the first turn of its first player. Only that player and their units change, in this order, all as one passive action, start-turn, returned as `{ spendFuel, loseFuel, endGame, addFunds, repairAll, supplyAll }`, the result of each step, the end of the game when the loss of units to fuel names a winner included, left out when the step is not carried out:

1. **Ready:** each of their units can move and act again. End-turn does this as it hands the turn over, and the units of a new game start ready.
2. **Fuel:** spend-fuel, right after, with no route of its own: each of their units on the map spends the daily fuel of its definition, its `fuelDaily`, such as 2 for a copter, 5 for a fighter or a bomber and 1 for a ship, or the `cost` of the definition of its stealth while it is in stealth, such as 5 for a dived sub, never below none. A unit whose move definition sets `destroyedWithoutFuel`, as the air and sea moves do, is destroyed once it has none, with everything it holds: it crashes or sinks before its outpost or an APC can refill it. A unit a transporter holds spends nothing, and a player whose last units run dry is [defeated](#winning-and-losing).
3. **Funds:** add-funds, right after spend-fuel, also with no route of its own: the player gets 1000 for each outpost they hold, never past the funds max of their definition, before any repair is paid for.
4. **Repair:** repair-all, right after add-funds, also with no route of its own: each of their units on an outpost they hold whose repair allows the unit, such as a fighter on an airport or a tank on a city, is refilled with fuel and ammo for free. It is also repaired by 20 health, never past full, for a tenth of its cost per 10 health or part of it, or by 10 when the funds only cover that, as far as the funds go, in the order the units are held. Cities and HQs repair and refill the ground units a factory deploys, though they deploy nothing.
5. **Supply:** supply-all, right after repair-all, also with no route of its own: each of their units with a supply, such as an APC, supplies the units beside it as the supply action would. It is not the unit's action, so the unit can still move and act.

### Winning and losing

A game is won by one of four losses, each carried out as part of the action that can meet its win condition, whose result holds it, left out when it is not met, so no loss has a route of its own. A loss names the winner in its `win` once the game is won, whose definition names the win condition met and whose `reason` is the name of the loss. **end-game**, the `endGame` of the action whose loss names a winner, carried out right after the loss, records the end as `{ game, win }`: it saves the `win` and sets the game's `winId` to it, and every action on the game is refused from then on. It has no route of its own either.

The first three defeat players. Each checks every player not yet defeated at once, and flags the players it defeats as `defeated`, which they stay: they are kept in the game, but the end of each turn skips them, as do the funds, repair and supply that start a turn. The game ends once one player is left undefeated in a free-for-all, the win's `playerId`, or once the players left undefeated are all on one team, the win's `teamId`, which every player on it shares, defeated or not.

- **lose-headquarters**, the `loseHeadquarters` of a completed capture of a headquarters, an outpost whose definition sets `headquarters`, as `{ game, players, units, outposts, win }`: the players left with no headquarters. Their `units` leave with everything each holds, and their `outposts` go to the player who captured. The win is a `headquarters` win.
- **lose-units**, the `loseUnits` of an attack, as `{ game, players, outposts, win }`: the players of the units it destroys, the target's or the attacker's when a counterattack destroys it, once they have no units left. Their `outposts` are left to no player. The win is a `units` win.
- **lose-fuel**, the `loseFuel` of the start of a turn, after spend-fuel, as lose-units: the player whose last units run dry, at the start of their turn. The win is a `units` win, with `lose-fuel` as its reason.
- **lose-turns**, the `loseTurns` of an end-turn whose game reaches the `turnsMax` of the game definition, so every day up to it is played in full, as `{ game, win }`: a `turns` win for the undefeated player who holds the most outposts, or the team whose players hold the most together, or a draw, with neither a `playerId` nor a `teamId`, when they tie for the most, as on a day limit of Advance Wars By Web. It defeats no one, and the start of the next turn is refused, since the end-game the end-turn carries out has ended the game.

`players` are the players defeated, and `win` is left out until the game is won. A player who lost no unit is never defeated by the loss of units, even one who has yet to deploy any, and a player defeated on their own turn, by the counterattack that destroys their last unit or by their fuel, ends it, unless the game is won: end-turn follows the action that defeats them, and the start of the next player's turn follows it.

### Saving

**save-game** writes the objects of a game the server holds, the game itself and every object that names it, to the object file of their scope, as `{ gameId }`, with no route of its own, and leaves every other object there as it was last written. It comes last after an end-turn, once every action that follows it is carried out, even when the game ends, so the changes to any other game stay in memory until the end of one of its own turns, and those to the maps, which belong to no game, until a shutdown.

**save-all** writes every object the server holds to the object file of its scope, as `{}`, the `saveAll` of a shutdown, which carries it out as its sub-action: it is reserved for the whole server, and has no route of its own.

Each save writes each file in full before anything else is carried out, so what a response gives is in storage by the time it is sent, and a server started again on the same files picks up where the last one left off. Every other action changes only what the server holds in memory.

## Errors

The body is `{ "error": "…" }`.

| Status | When |
|---|---|
| `400` | an argument is missing (on a `POST`, or one that is not listable) |
| `404` | an id is not found, or a `GET` action cannot be carried out |
| `409` | a `POST` action cannot be carried out |
