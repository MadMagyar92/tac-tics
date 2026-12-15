import type {
  ActionInput,
  ActionResult,
  ActionRoute,
  ActionRouteArgument,
  ActionRouteMove,
  ActionRouteValue,
  ActionRouteValueEntry,
  ConditionalPassiveRoute,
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
  type SaveGameActionInput,
  type ShutdownActionInput,
  type ShutdownActionResult,
  type StartTurnActionResult,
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
import { SAVE_GAME_ACTION } from "../action/passive/save-game";
import { START_TURN_ACTION } from "../action/passive/start-turn";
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
    inputOf: (_objectService, name, input, values) => {
      const target = getValueFromKey<DefinitionKey>(values, "mapName");
      return { name, ...input, target };
    },
  }),
  defineAction<ObjectInput, ShutdownActionInput, ShutdownActionResult>({
    name: SHUTDOWN_ACTION,
    scope: undefined,
    arguments: [],
    inputOf: (_objectService, name, input) => ({ name, ...input }),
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
    inputOf: (_objectService, name, input, values) => {
      const target = getValueFromKey<DefinitionKey>(values, "gameName");
      return { name, ...input, target };
    },
  }),
  defineAction<GameObjectInput, EndTurnActionInput, EndTurnActionResult>({
    name: END_TURN_ACTION,
    scope: AppScope.Game,
    arguments: [],
    inputOf: (_objectService, name, input) => ({ name, ...input }),
  }),
  defineAction<GameObjectInput, ResignActionInput, ResignActionResult>({
    name: RESIGN_ACTION,
    scope: AppScope.Game,
    arguments: [],
    inputOf: (_objectService, name, input) => ({ name, ...input }),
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
    inputOf: (_objectService, name, input, values) => {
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
    inputOf: (objectService, name, { interrupted, ...input }, values) => {
      const target = getValueFromKey<UnitObject>(values, "targetId");
      return interrupted ? getWaitInput(objectService, input) : { name, ...input, target };
    },
    move: getPathMove(false),
  }),
  defineAction<MovedUnitObjectInput, CaptureActionInput | WaitActionInput, CaptureActionResult | WaitActionResult>({
    name: CAPTURE_ACTION,
    scope: AppScope.Unit,
    arguments: [getPathArgument()],
    inputOf: (objectService, name, { interrupted, ...input }) => {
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
    inputOf: (objectService, name, { interrupted, ...input }, values) => {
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
    inputOf: (objectService, name, { interrupted, ...input }) => (interrupted ? getWaitInput(objectService, input) : { name, ...input }),
    move: getPathMove(false),
  }),
  defineAction<MovedUnitObjectInput, StealthActionInput | WaitActionInput, StealthActionResult | WaitActionResult>({
    name: STEALTH_ACTION,
    scope: AppScope.Unit,
    arguments: [getPathArgument()],
    inputOf: (objectService, name, { interrupted, ...input }) => (interrupted ? getWaitInput(objectService, input) : { name, ...input }),
    move: getPathMove(false),
  }),
  defineAction<MovedUnitObjectInput, WaitActionInput | JoinActionInput | LoadActionInput, WaitActionResult | JoinActionResult | LoadActionResult>({
    name: MOVE_ACTION,
    scope: AppScope.Unit,
    arguments: [getPathArgument()],
    inputOf: (objectService, _name, { move, interrupted, ...input }) => {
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

/**
 * The routes of every passive action, each carried out on a POST to the route of an action its `triggerOn` names, right after that action, on the game as it is saved once the actions before it are carried out.
 * The end of a turn, and a new game, which starts the first turn of its first player, are followed by the start of the turn of the player whose turn it is, which carries out, in order, the daily fuel of
 * their units, the loss of units to fuel, their funds, the repair of all their units and the supply of all their units. A resignation is followed by the end of the turn of the player who resigns, and so by
 * the start of the next. An attack carries out the loss of units of the players it leaves with no units, a completed capture of a headquarters the loss of headquarters, the start of a turn the loss of
 * units to fuel, and the end of a turn the loss of turns once the game surpasses the turns max of its definition, as turns count from 0, so no loss has a route of its own. Each loss names the winner
 * once the game is won, and the action carries out the end of the game right after it, which records the win, so the end of the game has no route of its own either: the start of a turn that
 * follows an end of a turn that ends the game is refused, since the game is over. A defeat on the turn of the defeated player is followed by the end of their turn, unless the game is won: the end
 * of the turn follows an attack, whose counterattack can destroy the last unit of the attacker, and a start of a turn as a conditional route, triggered only by a result whose defeat takes the player who
 * has the turn, so the start of a turn, which follows the end of one, cannot loop. A capture never ends the turn, since the capturer holds the headquarters it completes.
 * The end of a turn, once every action that follows it is carried out, is followed last by the save of its game, which writes the objects of that game alone to storage, so the changes to any other game
 * stay in memory until its own turn ends. The save of all objects, of every game and of no game, such as maps, is reserved for the whole server: the shutdown carries it out, so it has no route of its own.
 */
export const PASSIVE_ROUTES: (PassiveRoute<ActionResult> | ConditionalPassiveRoute<ActionResult>)[] = [
  { name: END_TURN_ACTION, triggerOn: [RESIGN_ACTION], inputOf: getGameInput },
  { name: END_TURN_ACTION, triggerOn: [ATTACK_ACTION], inputOf: getInputFromUnit, triggerIf: isTurnLostToAttack },
  { name: END_TURN_ACTION, triggerOn: [START_TURN_ACTION], inputOf: getInputFromStartTurn, triggerIf: isTurnLostToFuel },
  { name: START_TURN_ACTION, triggerOn: [END_TURN_ACTION, NEW_GAME_ACTION], inputOf: getGameInput },
  { name: SAVE_GAME_ACTION, triggerOn: [END_TURN_ACTION], inputOf: getGameIdInput },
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
    inputOf: (_objectService, { game, unit }, values) => {
      const targets = getValueFromKey<(TerrainObject | OutpostObject)[]>(values, "pathId");
      return targets.length > 0 ? { name: MOVE_ACTION, game, unit, targets, canEndOnAlly } : undefined;
    },
    getObjectInput: (input, { unit, interrupted }) => (interrupted ? { ...input, unit, interrupted } : { ...input, unit }),
  };
}

function getPathMoveForJoin(): ActionRouteMove<MovedUnitObjectInput, MoveActionResult> {
  const pathMove = getPathMove(true);
  return {
    inputOf: pathMove.inputOf,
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

function getInputFromUnit(objectService: ObjectService, name: string, { unit }: AttackActionResult): (ActionInput & GameObjectInput) | undefined {
  return getInputFromGameId(objectService, name, unit.identifier.gameId);
}

function isTurnLostToAttack({ loseUnits }: AttackActionResult): boolean {
  return isTurnLostToDefeat(loseUnits);
}

function isTurnLostToDefeat(defeat: LoseUnitsActionResult | undefined): boolean {
  return defeat !== undefined && defeat.win === undefined && defeat.players.some(({ order }) => order === defeat.game.playerTurn);
}

function getInputFromStartTurn(objectService: ObjectService, name: string, { loseFuel }: StartTurnActionResult): (ActionInput & GameObjectInput) | undefined {
  return loseFuel && getInputFromGameId(objectService, name, loseFuel.game.identifier.id);
}

function isTurnLostToFuel({ loseFuel }: StartTurnActionResult): boolean {
  return isTurnLostToDefeat(loseFuel);
}

function getGameIdInput(_objectService: ObjectService, name: string, { game }: ActionResult & GameObjectInput): SaveGameActionInput {
  return { name, gameId: game.identifier.id };
}
