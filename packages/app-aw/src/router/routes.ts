import type {
  ActionInput,
  ActionResult,
  ActionRoute,
  ActionRouteArgument,
  ActionRouteMove,
  ActionRouteValue,
  ActionRouteValueEntry,
  DefinitionKey,
  ObjectInput,
  ObjectRoute,
  ObjectService,
  PassiveRoute,
} from "@tac-tics/api";
import {
  AppScope,
  type AttackActionInput,
  type AttackActionResult,
  type CaptureActionInput,
  type CaptureActionResult,
  type DeployActionInput,
  type DeployActionResult,
  type EndTurnActionInput,
  type EndTurnActionResult,
  type GameObject,
  type GameObjectInput,
  type JoinActionInput,
  type JoinActionResult,
  type LoadActionInput,
  type LoadActionResult,
  type LoseHeadquartersActionInput,
  type LoseUnitsActionInput,
  type LoseUnitsActionResult,
  type MapObjectInput,
  type MoveActionResult,
  type MoveObject,
  type NewGameActionInput,
  type NewGameActionResult,
  type NewMapActionInput,
  type NewMapActionResult,
  type OutpostObject,
  type OutpostObjectInput,
  type ResignActionInput,
  type ResignActionResult,
  type ShutdownActionInput,
  type ShutdownActionResult,
  type SpendFuelActionResult,
  type StealthActionInput,
  type StealthActionResult,
  type SupplyActionInput,
  type SupplyActionResult,
  type TeamObject,
  type TerrainObject,
  type TransportActionInput,
  type TransportActionResult,
  type TransportObject,
  type UnitObject,
  type UnitObjectInput,
  type WaitActionInput,
  type WaitActionResult,
} from "@tac-tics/api-aw";
import { sameKey, samePosition } from "@tac-tics/app";
import { ATTACK_ACTION } from "../action/command/attack";
import { CAPTURE_ACTION } from "../action/command/capture";
import { JOIN_ACTION } from "../action/command/join";
import { LOAD_ACTION } from "../action/command/load";
import { MOVE_ACTION } from "../action/command/move";
import { STEALTH_ACTION } from "../action/command/stealth";
import { SUPPLY_ACTION } from "../action/command/supply";
import { TRANSPORT_ACTION } from "../action/command/transport";
import { WAIT_ACTION } from "../action/command/wait";
import { DEPLOY_ACTION } from "../action/deploy";
import { END_TURN_ACTION } from "../action/end-turn";
import { NEW_GAME_ACTION } from "../action/new-game";
import { NEW_MAP_ACTION } from "../action/new-map";
import { ADD_FUNDS_ACTION } from "../action/passive/add-funds";
import { END_GAME_ACTION } from "../action/passive/end-game";
import { LOSE_FUEL_ACTION } from "../action/passive/lose-fuel";
import { LOSE_HEADQUARTERS_ACTION } from "../action/passive/lose-headquarters";
import { LOSE_UNITS_ACTION } from "../action/passive/lose-units";
import { REPAIR_ALL_ACTION } from "../action/passive/repair-all";
import { SAVE_ALL_ACTION } from "../action/passive/save-all";
import { SPEND_FUEL_ACTION } from "../action/passive/spend-fuel";
import { SUPPLY_ALL_ACTION } from "../action/passive/supply-all";
import { RESIGN_ACTION } from "../action/resign";
import { SHUTDOWN_ACTION } from "../action/shutdown";
import { getTeammateIdsFromTeams, getUnitAtPosition } from "../common/getters";
import { isVisibleTo } from "../common/validators";

/**
 * The objects of a unit, with the unit's move as the move before the action leaves it, when the route's move gives it, and whether a unit the player cannot
 * see interrupted that move.
 */
type MovedUnitObjectInput = UnitObjectInput & { move?: MoveObject; interrupted?: boolean };

export const OBJECT_ROUTES: ObjectRoute[] = [
  {
    scope: AppScope.Game,
    children: [
      { scope: AppScope.Player, children: [] },
      { scope: AppScope.Team, children: [] },
      { scope: AppScope.Outpost, children: [{ scope: AppScope.Deploy, children: [] }] },
      {
        scope: AppScope.Unit,
        children: [
          { scope: AppScope.Move, children: [] },
          { scope: AppScope.Attack, children: [] },
          { scope: AppScope.Transport, children: [] },
          { scope: AppScope.Capture, children: [] },
          { scope: AppScope.Supply, children: [] },
          { scope: AppScope.Stealth, children: [] },
        ],
      },
      { scope: AppScope.Win, children: [] },
    ],
  },
  { scope: AppScope.Map, children: [{ scope: AppScope.Terrain, children: [] }] },
];

/**
 * The routes of every action, each linked to the route of the objects it acts on, with the arguments it reads from the sections of its path.
 * New maps and the shutdown are server actions, new games act on a map, ending the turn and resigning on a game, deploying on an outpost, and attacking, capturing, transporting (unloading), supplying, going into stealth or out of it, and moving on a unit.
 * The last argument of each action of a unit is the path the unit moves along before it acts, which is optional: left off, the unit acts where it stands. The move is
 * planned first, then the action on the unit as the move leaves it, before either is saved.
 * Moving carries out the action the square the move leaves the unit on implies: a wait on an empty square, or its own, and on another unit, the only other square a move
 * can end on, a join into the ally of its kind there, or else a load into the transporter there, found as a capture finds its outpost, and gives a join the unit's move
 * as the move leaves it, since it joins the fuel the path left. An attack lists and finds only the targets the unit's player and their teammates can see.
 * A move a unit the player cannot see interrupts, such as a dived sub, turns every action of a unit into a wait where the move stops, with the move saved, unless it
 * stops on another unit's square, which nothing can be carried out on.
 * The actions that follow another have their own routes, in {@link PASSIVE_ROUTES}.
 */
export const ACTION_ROUTES: ActionRoute<ObjectInput, ActionInput, ActionResult>[] = [
  defineAction<ObjectInput, NewMapActionInput, NewMapActionResult>({
    name: NEW_MAP_ACTION,
    scope: undefined,
    arguments: [
      {
        key: "mapName",
        resolve: (_objectService, _input, name) => ({ scope: AppScope.Map, name }),
      },
    ],
    getInput: (_objectService, name, input, values) => {
      const target = getValueFromKey<DefinitionKey>(values, "mapName");
      return { name, ...input, target };
    },
  }),
  defineAction<ObjectInput, ShutdownActionInput, ShutdownActionResult>({
    name: SHUTDOWN_ACTION,
    scope: undefined,
    arguments: [],
    getInput: (_objectService, name, input) => ({ name, ...input }),
  }),
  defineAction<MapObjectInput, NewGameActionInput, NewGameActionResult>({
    name: NEW_GAME_ACTION,
    scope: AppScope.Map,
    arguments: [
      {
        key: "gameName",
        resolve: (_objectService, _input, name) => ({ scope: AppScope.Game, name }),
      },
    ],
    getInput: (_objectService, name, input, values) => {
      const target = getValueFromKey<DefinitionKey>(values, "gameName");
      return { name, ...input, target };
    },
  }),
  defineAction<GameObjectInput, EndTurnActionInput, EndTurnActionResult>({
    name: END_TURN_ACTION,
    scope: AppScope.Game,
    arguments: [],
    getInput: (_objectService, name, input) => ({ name, ...input }),
  }),
  defineAction<GameObjectInput, ResignActionInput, ResignActionResult>({
    name: RESIGN_ACTION,
    scope: AppScope.Game,
    arguments: [],
    getInput: (_objectService, name, input) => ({ name, ...input }),
  }),
  defineAction<OutpostObjectInput, DeployActionInput, DeployActionResult>({
    name: DEPLOY_ACTION,
    scope: AppScope.Outpost,
    arguments: [
      {
        key: "unitName",
        resolve: (_objectService, _input, name) => ({ scope: AppScope.Unit, name }),
      },
    ],
    getInput: (_objectService, name, input, values) => {
      const target = getValueFromKey<DefinitionKey>(values, "unitName");
      return { name, ...input, target };
    },
  }),
  defineAction<MovedUnitObjectInput, AttackActionInput | WaitActionInput, AttackActionResult | WaitActionResult>({
    name: ATTACK_ACTION,
    scope: AppScope.Unit,
    arguments: [
      {
        key: "targetId",
        resolve: (objectService, { game, unit }, id) => loadVisibleUnitFromGame(objectService, game, unit, id),
        resolveAll: (objectService, { game, unit }) => loadVisibleOthersFromGame(objectService, game, unit),
      },
      getPathArgument(),
    ],
    getInput: (objectService, name, { interrupted, ...input }, values) => {
      const target = getValueFromKey<UnitObject>(values, "targetId");
      return interrupted ? getWaitInput(objectService, input) : { name, ...input, target };
    },
    move: getPathMove(false),
  }),
  defineAction<MovedUnitObjectInput, CaptureActionInput | WaitActionInput, CaptureActionResult | WaitActionResult>({
    name: CAPTURE_ACTION,
    scope: AppScope.Unit,
    arguments: [getPathArgument()],
    getInput: (objectService, name, { interrupted, ...input }) => {
      if (interrupted) {
        return getWaitInput(objectService, input);
      }
      const target = [...objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, input.game.identifier.id).values()].find((outpost) => samePosition(outpost.position, input.unit.position));
      return target && { name, ...input, target };
    },
    move: getPathMove(false),
  }),
  defineAction<MovedUnitObjectInput, TransportActionInput | WaitActionInput, TransportActionResult | WaitActionResult>({
    name: TRANSPORT_ACTION,
    scope: AppScope.Unit,
    arguments: [
      {
        key: "targetId",
        resolve: (objectService, { game }, id) => loadUnitFromGame(objectService, game.identifier.id, id),
        resolveAll: (objectService, { game, unit }) => loadTransportedFromUnit(objectService, game, unit),
      },
      {
        key: "terrainId",
        resolve: (objectService, { game }, id) => loadTerrainFromGame(objectService, game.identifier.id, game.mapId, id),
        resolveAll: (objectService, { game }) => loadAllTerrainFromGame(objectService, game),
      },
      getPathArgument(),
    ],
    getInput: (objectService, name, { interrupted, ...input }, values) => {
      const target = getValueFromKey<UnitObject>(values, "targetId");
      const terrain = getValueFromKey<TerrainObject | OutpostObject>(values, "terrainId");
      return interrupted ? getWaitInput(objectService, input) : { name, ...input, target, terrain };
    },
    move: getPathMove(false),
  }),
  defineAction<MovedUnitObjectInput, SupplyActionInput | WaitActionInput, SupplyActionResult | WaitActionResult>({
    name: SUPPLY_ACTION,
    scope: AppScope.Unit,
    arguments: [getPathArgument()],
    getInput: (objectService, name, { interrupted, ...input }) => (interrupted ? getWaitInput(objectService, input) : { name, ...input }),
    move: getPathMove(false),
  }),
  defineAction<MovedUnitObjectInput, StealthActionInput | WaitActionInput, StealthActionResult | WaitActionResult>({
    name: STEALTH_ACTION,
    scope: AppScope.Unit,
    arguments: [getPathArgument()],
    getInput: (objectService, name, { interrupted, ...input }) => (interrupted ? getWaitInput(objectService, input) : { name, ...input }),
    move: getPathMove(false),
  }),
  defineAction<MovedUnitObjectInput, WaitActionInput | JoinActionInput | LoadActionInput, WaitActionResult | JoinActionResult | LoadActionResult>({
    name: MOVE_ACTION,
    scope: AppScope.Unit,
    arguments: [getPathArgument()],
    getInput: (objectService, _name, { move, interrupted, ...input }) => {
      if (interrupted) {
        return getWaitInput(objectService, input);
      }
      const target = loadOtherAtPosition(objectService, input.game, input.unit);
      if (!target) {
        return { name: WAIT_ACTION, ...input };
      }
      return sameKey(target.definition, input.unit.definition) ? move && { name: JOIN_ACTION, ...input, move, target } : { name: LOAD_ACTION, ...input, target };
    },
    move: getPathMoveForJoin(),
  }),
];

/** The actions that start the turn of a player: the end of the turn before it, and a new game, which starts the first turn of its first player. */
const START_TURN = [END_TURN_ACTION, NEW_GAME_ACTION];

/**
 * The routes of every passive action, each carried out on a POST to the route of an action it follows, right after that action, on the game as it is saved once the actions before it are carried out.
 * The start of a turn, at the end of the turn before it or in a new game, is followed by the daily fuel of the units of the player whose turn it is, then by their funds, then by the repair of all their units,
 * then by the supply of all their units, and a resignation by the end of the turn of the player who resigns, which the same four follow in turn.
 * Each win condition follows the action that can meet it: a completed capture, which can take a headquarters, an attack that destroys the last units of either side, and the daily fuel that destroys
 * the last units of the player whose turn it is. A defeat on the turn of the defeated player, by an attack, is followed by the end of their turn, unless the game is over.
 * The end of a turn that reaches the turns max of the game is followed by the end of the game first, so the start of the next turn is refused once the game is over.
 * The end of a turn, once every action that follows it is carried out, and a shutdown are followed last by the save of all objects, which writes them to storage.
 */
export const PASSIVE_ROUTES: PassiveRoute<ActionResult>[] = [
  { name: END_TURN_ACTION, follows: [RESIGN_ACTION], getInput: getGameInput },
  { name: END_TURN_ACTION, follows: [LOSE_UNITS_ACTION], getInput: getInputFromDefeat },
  { name: END_GAME_ACTION, follows: [END_TURN_ACTION], getInput: getGameInput },
  { name: SPEND_FUEL_ACTION, follows: START_TURN, getInput: getGameInput },
  { name: ADD_FUNDS_ACTION, follows: START_TURN, getInput: getGameInput },
  { name: REPAIR_ALL_ACTION, follows: START_TURN, getInput: getGameInput },
  { name: SUPPLY_ALL_ACTION, follows: START_TURN, getInput: getGameInput },
  { name: LOSE_HEADQUARTERS_ACTION, follows: [CAPTURE_ACTION], getInput: getInputFromCapture },
  { name: LOSE_UNITS_ACTION, follows: [ATTACK_ACTION], getInput: getInputFromAttack },
  { name: LOSE_FUEL_ACTION, follows: [SPEND_FUEL_ACTION], getInput: getInputFromSpentFuel },
  { name: SAVE_ALL_ACTION, follows: [END_TURN_ACTION, SHUTDOWN_ACTION], getInput: getServerInput },
];

function defineAction<I extends ObjectInput, J extends ActionInput & I, R extends ActionResult>(
  route: ActionRoute<I, J, R>,
): ActionRoute<I, J, R> {
  return route;
}

function getValueFromKey<O extends ActionRouteValue>(values: ActionRouteValueEntry<any>[], key: string): O {
  return values.find((value) => value.key === key)!.value;
}

function loadVisibleUnitFromGame(objectService: ObjectService, game: GameObject, unit: UnitObject, id: string): UnitObject | undefined {
  const target = loadUnitFromGame(objectService, game.identifier.id, id);
  const units = [...objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()];
  return target && isVisibleTo(target, loadTeammateIdsFromGame(objectService, game.identifier.id, unit.playerId), units) ? target : undefined;
}

function loadUnitFromGame(objectService: ObjectService, gameId: string, id: string): UnitObject | undefined {
  return objectService.load<UnitObject>(AppScope.Unit, { id, gameId });
}

function loadTeammateIdsFromGame(objectService: ObjectService, gameId: string, playerId: string): string[] {
  return getTeammateIdsFromTeams([...objectService.loadAllFromGame<TeamObject>(AppScope.Team, gameId).values()], playerId);
}

function loadVisibleOthersFromGame(objectService: ObjectService, game: GameObject, unit: UnitObject): UnitObject[] {
  const units = [...objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()];
  const teammateIds = loadTeammateIdsFromGame(objectService, game.identifier.id, unit.playerId);
  return units.filter((other) => other.identifier.id !== unit.identifier.id && isVisibleTo(other, teammateIds, units));
}

function getWaitInput(objectService: ObjectService, { game, unit }: UnitObjectInput): WaitActionInput | undefined {
  return loadOtherAtPosition(objectService, game, unit) ? undefined : { name: WAIT_ACTION, game, unit };
}

function loadOtherAtPosition(objectService: ObjectService, game: GameObject, unit: UnitObject): UnitObject | undefined {
  return getUnitAtPosition(loadOthersFromGame(objectService, game, unit), unit.position);
}

function loadOthersFromGame(objectService: ObjectService, game: GameObject, unit: UnitObject): UnitObject[] {
  return [...objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ identifier }) => identifier.id !== unit.identifier.id);
}

function getPathArgument(): ActionRouteArgument<UnitObjectInput, TerrainObject | OutpostObject> {
  return {
    key: "pathId",
    many: true,
    optional: true,
    resolve: (objectService, { game }, id) => loadTerrainFromGame(objectService, game.identifier.id, game.mapId, id),
  };
}

function loadTerrainFromGame(objectService: ObjectService, gameId: string, mapId: string, id: string): TerrainObject | OutpostObject | undefined {
  return objectService.load<TerrainObject>(AppScope.Terrain, { id, mapId }) ?? objectService.load<OutpostObject>(AppScope.Outpost, { id, gameId });
}

function getPathMove(canEndOnAlly: boolean): ActionRouteMove<MovedUnitObjectInput, MoveActionResult> {
  return {
    getInput: (_objectService, { game, unit }, values) => {
      const targets = getValueFromKey<(TerrainObject | OutpostObject)[]>(values, "pathId");
      return targets.length > 0 ? { name: MOVE_ACTION, game, unit, targets, canEndOnAlly } : undefined;
    },
    getObjectInput: (input, { unit, interrupted }) => (interrupted ? { ...input, unit, interrupted } : { ...input, unit }),
  };
}

function getPathMoveForJoin(): ActionRouteMove<MovedUnitObjectInput, MoveActionResult> {
  const pathMove = getPathMove(true);
  return {
    getInput: pathMove.getInput,
    getObjectInput: (input, result) => {
      const moved = pathMove.getObjectInput(input, result);
      return moved && { ...moved, move: result.move };
    },
  };
}

function loadTransportedFromUnit(objectService: ObjectService, game: GameObject, unit: UnitObject): UnitObject[] {
  const transport = unit.transportId && objectService.load<TransportObject>(AppScope.Transport, { id: unit.transportId, gameId: game.identifier.id, unitId: unit.identifier.id });
  const unitIds = transport ? transport.unitIds : [];
  return [...objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ identifier }) => unitIds.includes(identifier.id));
}

function loadAllTerrainFromGame(objectService: ObjectService, game: GameObject): (TerrainObject | OutpostObject)[] {
  return [
    ...[...objectService.loadAll<TerrainObject>(AppScope.Terrain).values()].filter(({ identifier }) => identifier.mapId === game.mapId),
    ...objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values(),
  ];
}

function getGameInput(objectService: ObjectService, name: string, { game }: ActionResult & GameObjectInput): (ActionInput & GameObjectInput) | undefined {
  return getInputFromGameId(objectService, name, game.identifier.id);
}

function getInputFromGameId(objectService: ObjectService, name: string, gameId: string): (ActionInput & GameObjectInput) | undefined {
  const game = objectService.load<GameObject>(AppScope.Game, { id: gameId });
  return game && { name, game };
}

function getInputFromDefeat(objectService: ObjectService, name: string, { game, players }: LoseUnitsActionResult): (ActionInput & GameObjectInput) | undefined {
  const input = getInputFromGameId(objectService, name, game.identifier.id);
  return input && !input.game.winId && players.some(({ order }) => order === input.game.playerTurn) ? input : undefined;
}

function getInputFromCapture(objectService: ObjectService, name: string, { unit, capture }: CaptureActionResult): LoseHeadquartersActionInput | undefined {
  const input = capture.health <= 0 ? getInputFromGameId(objectService, name, unit.identifier.gameId) : undefined;
  return input && { ...input, playerId: unit.playerId };
}

function getInputFromAttack(objectService: ObjectService, name: string, { unit, target }: AttackActionResult): LoseUnitsActionInput | undefined {
  return getInputFromDestroyed(objectService, name, [unit, target].filter(({ health }) => health <= 0));
}

function getInputFromDestroyed(objectService: ObjectService, name: string, destroyed: UnitObject[]): LoseUnitsActionInput | undefined {
  const input = destroyed.length > 0 ? getInputFromGameId(objectService, name, destroyed[0].identifier.gameId) : undefined;
  return input && { ...input, playerIds: destroyed.map(({ playerId }) => playerId) };
}

function getInputFromSpentFuel(objectService: ObjectService, name: string, { destroyed }: SpendFuelActionResult): LoseUnitsActionInput | undefined {
  return getInputFromDestroyed(objectService, name, destroyed);
}

function getServerInput(_objectService: ObjectService, name: string): ActionInput {
  return { name };
}
