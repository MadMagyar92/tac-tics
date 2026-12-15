# @tac-tics/app-aw

The Advance Wars implementation of the tac-tics engine. This checklist compares it with the Advance Wars games, mostly the first two (the 18 units here are the first game's), with Dual Strike noted where it adds something. Checked items are in place; unchecked items are what is left to build.

Names in this repo differ from the game's in a few places: an **outpost** is a property, a **factory** is a base, **health** runs 0–100 (the game shows it as 1–10), and a **deploy** is what a property can build.

## In place

- [x] The 18 units of the first game, with cost, move, vision, fuel, ammo and range
- [x] Terrain with defense stars: plain, woods, mountain, road, bridge, river, sea, shoal, reef
- [x] Properties with defense stars: city, factory, airport, port, HQ
- [x] Move costs for foot, mech, tire, tread, air, sea and lander moves
- [x] Moves spend fuel, cannot pass enemies, and end on no other unit but the ally of a join or the transporter of a load
- [x] Direct and indirect attacks, with indirect attacks unable to fire after moving
- [x] Primary and secondary weapons, with ammo for each
- [x] The damage chart, scaled by the attacker's health and the target's terrain defense
- [x] Destroyed units take their cargo, capture, move, attacks and supply with them
- [x] Capture: 20 points, less the capturing unit's shown health each turn, starting over when the unit leaves or is destroyed
- [x] Building units at factories, airports and ports, paid from funds
- [x] Load and unload for the APC, T-copter, lander and cruiser
- [x] Income of 1000 per property at the start of each turn
- [x] Repair of 20 health and a free refill on the player's own factories, airports and ports at the start of the turn, at a tenth of the unit's cost per 10 health
- [x] APC supply, as an action and at the start of the turn
- [x] Days and turns for 2–4 players
- [x] Eight maps converted from `resources/`

## Fixes to rules already in place

- [x] Counterattacks: a target that survives a direct attack, and has a weapon that can damage the attacker, fires back.
- [ ] ~~Damage uses shown health (rounded up to tens) for the attacker's strength and the target's terrain defense, not exact health.~~ Not wanted: this is a balanced, competitive implementation, so damage and health stay exact percents. The UI can show health its own way.
- [ ] ~~Luck: each attack adds a random 0–9% to its damage.~~ Not wanted, for the same reason.
- [x] Air units get no defense from the terrain under them: their unit definitions set `ignoreDefense`, which gives a unit no defense on any square.
- [ ] ~~Secondary weapons (machine guns) need no ammo. Today they hold 99 rounds as a stand-in.~~ 99 is basically inifinity.
- [x] A unit built this turn cannot move or act until the next turn: it is deployed as moved and acted.
- [x] Only the player whose turn it is can move or act with their units: attack, capture, join, load, transport, supply and wait check the turn, as deploy does.
- [x] Moving and acting are one command: each action of a unit (attack, capture, unload, supply, and moving) takes the path the unit moves along first, and leaving the path off acts where the unit stands. The route plans the move, then the action on the unit where the move leaves it, saves both or neither, and returns both results. A unit cannot come back to act later in the turn. Moving carries out the action the square its path ends on implies: a wait, which ends a unit's turn without acting, on an empty square or where the unit stands, and on another unit, the only route whose path can end on one, a join into the damaged ally of its kind there, or a load into the ally transporter there.
- [x] Naval moves: the lander and cruiser move 6 and the sub and battleship 5.

## Ending a turn

What end-turn, and the start-turn of the next player that follows it (spend-fuel, lose-fuel, add-funds, repair-all and supply-all), still has to do.

- [x] Cities and HQs repair and refill ground units. Each outpost definition names the deploy definition of the units it repairs, its `repair`: cities, HQs and factories repair the units a factory deploys, airports and ports those they deploy.
- [x] The first player gets the start of their first turn (fuel, income, repair, supply): start-turn follows a new game, as it follows the end of a turn.
- [x] Funds stop at the player definition's `fundsMax`: add-funds never adds past it.
- [x] Daily fuel: copters burn 2 a day, fighters and bombers 5, and ships 1, each unit definition's `fuelDaily`, which spend-fuel spends first at the start of each turn. A dived sub's 5 waits for subs to dive.
- [x] Air units crash and ships sink when their fuel runs out: spend-fuel destroys a unit whose move definition sets `destroyedWithoutFuel` once it has none, before repair-all or an APC can refill it, as on the cartridge.
- [x] The game ends at the game definition's `turnsMax`: end-turn carries out lose-turns as its sub-action, which names the undefeated player holding the most properties the winner once the turn it moves on to reaches it, and end-game, which records the win, as its next, so the start of the next turn is refused. Players who tie for the most draw, as on a day limit of Advance Wars By Web.

## Missing rules

### Winning and losing

- [x] Capturing a player's HQ defeats them: a completed capture of a headquarters carries out lose-headquarters as its sub-action, which defeats every player left with no headquarters, an outpost whose definition sets `headquarters`. Their units leave the map, and the capturer gets their properties.
- [x] A player whose last unit is destroyed is defeated: an attack carries out lose-units as its sub-action, for either side, since a counterattack can destroy the attacker's last unit, and start-turn carries out lose-fuel right after the daily fuel, for a player whose last units run dry. Their properties are left to no player. A player who lost no unit, such as one who has yet to deploy any, is never defeated.
- [x] A defeated player is flagged as `defeated` and kept in the game: the end of each turn skips them, and so do the funds, repair and supply that start a turn. A player defeated on their own turn, by the counterattack that destroys their last unit or by their fuel, ends their turn, unless the game is over: end-turn follows the attack and the start of the turn as a conditional passive route, triggered only when its defeat takes the player who has the turn. A capture never ends the turn, since the capturer holds the headquarters it completes.
- [x] A player defeated by fuel at the start of their own turn hands the turn on: end-turn follows start-turn as a conditional passive route, triggered only when the lose-fuel of start-turn defeats the player who takes the turn and the game goes on. A conditional route can close a loop of passive actions, since its trigger stops it: no player is defeated twice. It only matters with three players or more.
- [x] The player whose turn it is can resign: they leave the game with their units, their properties are left to no player, and the turn passes.
- [x] A game records that it is over, and who won: its `winId`, the id of a win of the win condition met (`headquarters`, `units` or `turns`), with the winner, a player of a free-for-all or a team, or none for a draw, the turn it ended on, and the loss that met the win condition as its `reason`. A resignation that leaves one player, or one team, does not record a win yet.
- [x] Actions are refused once a game is over: the action service refuses every action on a game with a `winId`, passive actions included.

### Units

- [x] Join: a unit moves onto a damaged ally of its kind and merges into it, with health, fuel and ammo combined up to full. The ally keeps its square and its capture, and is marked as acted. Neither may hold units in its transport.
- [x] Subs dive and surface: the stealth command takes a unit whose definition names a `stealth` into stealth, or out of it again, as its action. A unit in stealth holds an empty stealth object, and spends the `cost` of its stealth definition each day in place of its own `fuelDaily`, 5 for a dived sub. Only the players with a unit next to it can see it, or move into it without interruption, and only with the units its stealth allows can they attack it. Any unit can take a stealth, such as the Stealth of later games.
- [x] Only cruisers and subs can attack a dived sub: the stealth definition's `allowed` lists the units that can attack a unit in stealth once it is seen, and only those can counterattack one.
- [x] An army can have at most 50 units: the game definition's `unitsMax`, which deploy never goes past.

### Teams

- [x] Players on the same team share victory and cannot attack each other: a team is an object of its game, with the `playerIds` of the players on it. The game definition's `teams` names a team definition for each of its teams, one for each number of players a team holds, such as `1-player`, `2-player` or `3-player`, with more to come as larger teams are allowed. The players are dealt onto the teams by their turn order, passing over a full team, and the teams leave that order as it is. A free-for-all names none, and its players are on no team.
- [x] Teammates cannot capture each other's properties, and a move can pass through a teammate's units, but not end on them.
- [x] Teammates share what they see: a unit in stealth next to a teammate's unit can be seen, and attacked, by the whole team.
- [x] The game ends once the players left undefeated are all on one team, which wins with its defeated players, and at the day limit, the team whose players hold the most properties together wins.

### Server

- [x] Games are saved: the passive action save-game writes the objects of a game held in memory, the game itself and every object that names it, to the object file of their scope, and leaves every other object there as it was last written. It follows the end of a turn, last, after every action that follows it, and names the game by its id alone, so it is carried out even once the game is over. The sub-action save-all, reserved for the whole server, writes every object held, as part of the server action shutdown, after which the server stops. Each file is written in full before anything else is carried out.
- [ ] The server knows which player is calling, so a player can only act on their own turn and see only what they should.
- [ ] A computer opponent.

### UI

The text UI (`renderTerrain` in the client package) stays. Alongside it:

- [x] Web components in the client package, as native custom elements, so it needs no React.
- [x] A game component, `<tac-game>`: one overarching game object that loads its game, players, outposts, units and the terrain of its map in bulk, and holds the grid of its squares.
- [x] Render the terrain, outposts and units of the game as components on a grid: each `<tac-square>` points to the `<tac-terrain>` or `<tac-outpost>` at its position and the `<tac-unit>` on it.
- [ ] Final sprites, in place of the placeholders the client's `sprite.ts` draws.
- [ ] Carry out actions from the UI: select a unit, preview its moves and actions with `GET`, and `POST` the one chosen.

### Fog of war

- [ ] Fog is a setting of a game.
- [ ] Units see as far as their vision, which unit definitions do not hold yet, and players see what their properties stand on.
- [ ] Infantry and mechs on mountains see 3 farther.
- [ ] Units in woods and reefs stay hidden unless an enemy is next to them.
- [ ] Objects a player cannot see are left out of what the server gives that player.
- [x] A move runs into a hidden enemy and stops: a unit in stealth the player cannot see interrupts it, and the action after it gives way to a wait where the move stops, with the move saved, unless the move stops on another unit's square. Fog will hide other units the same way.

### Improvements

- [x] Replace the game's `winnerId` with a `winId`, the id of a `win` object that holds the end of the match: the win condition met, the winner, or none for a draw, and the turn it ended on.
- [x] The actions that start a turn are one passive action: start-turn carries out spend-fuel, lose-fuel, add-funds, repair-all and supply-all in order, each planned on what the ones before it change, which a staged object service holds until start-turn commits, and its result holds the result of each.
- [x] Defeats are part of the action that can meet them: attack and capture each carry out two sub-actions, the attack or the capture itself and then lose-units or lose-headquarters, planned on a staged object service that holds what the first changes, as start-turn carries out lose-fuel, so no defeat has a passive route of its own. The result of each action is the result of the attack or the capture, with its defeat under `loseUnits` or `loseHeadquarters`. Every loss, the lose-turns that end-turn carries out at the day limit included, names the winner once the game is won, and end-game, the only action that records a win, is carried out by the action right after the loss, as one more of its sub-actions, so neither has a passive route.
- [ ] A win holds more statistics of the match, such as the units each player deployed and lost.
- [ ] Games of up to 8 players: game definitions past `4-player`, up to `8-player`, team games to match, such as `4-vs-4` with a `4-player` team definition, and maps that place that many players.
- [ ] Three more player types, for eight in all: player definitions after `black-hole`, each with its color in the client's `sprite.ts` and its army in the gallery.

### Advance Wars 2 and Dual Strike content

- [ ] Units: Neotank, Megatank, Piperunner, Oozium, Stealth, Black Bomb, Carrier, Black Boat. Triple Front's three Neotanks are Md tanks for now.
- [ ] Unit abilities: Stealth hides, Black Bomb explodes, Black Boat repairs.
- [ ] Pipes and pipe seams. Triple Front's and The Circle's pipes are sea for now.
- [ ] Missile silos, which fire once. Black Hole's, Meridian's and The Circle's silos are cities for now.
- [ ] Comm towers, which raise the attack of their owner's units.
- [ ] Labs.
- [ ] The maps in `resources/` that need the content above: Devil Lake, Devil Lake DS, Red Sand Desert, Ripple Wave, Spanned Island and Trapped.

### Weather

- [ ] Clear, rain and snow, with Dual Strike's sandstorm, and their effects on move costs, vision and range.

### Commanding officers

- [ ] Each player picks a CO.
- [ ] Each CO's everyday strengths and weaknesses: attack, defense, move, range, luck and unit cost.
- [ ] A power meter that fills from the damage a player deals and takes.
- [ ] CO Powers and Super CO Powers, and their effects.
- [ ] Tag powers, from Dual Strike.
