import type {
  ActionInput,
  ActionResult,
  ActionRoute,
  ActionRouteChain,
  ActionRouteValue,
  ActionRouteValueEntry,
  DefinitionKey,
  ObjectInput,
  ObjectRoute,
  ObjectService,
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
  type MapObjectInput,
  type MoveActionInput,
  type MoveActionResult,
  type NewGameActionInput,
  type NewGameActionResult,
  type NewMapActionInput,
  type NewMapActionResult,
  type OutpostObject,
  type OutpostObjectInput,
  type ResignActionInput,
  type ResignActionResult,
  type SupplyActionInput,
  type SupplyActionResult,
  type TerrainObject,
  type TransportActionInput,
  type TransportActionResult,
  type TransportObject,
  type UnitObject,
  type UnitObjectInput,
} from "@tac-tics/api-aw";
import { samePosition } from "@tac-tics/app";
import { ADD_FUNDS_ACTION } from "../action/add-funds";
import { ATTACK_ACTION } from "../action/attack";
import { CAPTURE_ACTION } from "../action/capture";
import { DEPLOY_ACTION } from "../action/deploy";
import { END_TURN_ACTION } from "../action/end-turn";
import { MOVE_ACTION } from "../action/move";
import { NEW_GAME_ACTION } from "../action/new-game";
import { NEW_MAP_ACTION } from "../action/new-map";
import { REPAIR_ALL_ACTION } from "../action/repair-all";
import { RESIGN_ACTION } from "../action/resign";
import { SUPPLY_ACTION } from "../action/supply";
import { SUPPLY_ALL_ACTION } from "../action/supply-all";
import { TRANSPORT_ACTION } from "../action/transport";

export const OBJECT_ROUTES: ObjectRoute[] = [
  {
    scope: AppScope.Game,
    children: [
      { scope: AppScope.Player, children: [] },
      { scope: AppScope.Outpost, children: [{ scope: AppScope.Deploy, children: [] }] },
      {
        scope: AppScope.Unit,
        children: [
          { scope: AppScope.Move, children: [] },
          { scope: AppScope.Attack, children: [] },
          { scope: AppScope.Transport, children: [] },
          { scope: AppScope.Capture, children: [] },
          { scope: AppScope.Supply, children: [] },
        ],
      },
    ],
  },
  { scope: AppScope.Map, children: [{ scope: AppScope.Terrain, children: [] }] },
];

/**
 * The routes of every action, each linked to the route of the objects it acts on, with the arguments it reads from the sections of its path.
 * New maps are server actions, new games act on a map, ending the turn and resigning on a game, deploying on an outpost, and attacking, capturing, moving, transporting (unloading) and supplying on a unit.
 * The end of a turn is followed by the funds of the next player, then by the repair of all their units, then by the supply of all their units, and a resignation by the end of the turn of the player who resigns, then by the same three.
 * Each action that follows another is carried out on the game as it is saved once the actions before it are carried out.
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
    buildInput: (_objectService, name, input, values) => {
      const target = getValueFromKey<DefinitionKey>(values, "mapName");
      return { name, ...input, target };
    },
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
    buildInput: (_objectService, name, input, values) => {
      const target = getValueFromKey<DefinitionKey>(values, "gameName");
      return { name, ...input, target };
    },
  }),
  defineAction<GameObjectInput, EndTurnActionInput, EndTurnActionResult>({
    name: END_TURN_ACTION,
    scope: AppScope.Game,
    arguments: [],
    buildInput: (_objectService, name, input) => ({ name, ...input }),
    chain: [getChainFromName(ADD_FUNDS_ACTION), getChainFromName(REPAIR_ALL_ACTION), getChainFromName(SUPPLY_ALL_ACTION)],
  }),
  defineAction<GameObjectInput, ResignActionInput, ResignActionResult>({
    name: RESIGN_ACTION,
    scope: AppScope.Game,
    arguments: [],
    buildInput: (_objectService, name, input) => ({ name, ...input }),
    chain: [getChainFromName(END_TURN_ACTION), getChainFromName(ADD_FUNDS_ACTION), getChainFromName(REPAIR_ALL_ACTION), getChainFromName(SUPPLY_ALL_ACTION)],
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
    buildInput: (_objectService, name, input, values) => {
      const target = getValueFromKey<DefinitionKey>(values, "unitName");
      return { name, ...input, target };
    },
  }),
  defineAction<UnitObjectInput, AttackActionInput, AttackActionResult>({
    name: ATTACK_ACTION,
    scope: AppScope.Unit,
    arguments: [
      {
        key: "targetId",
        resolve: (objectService, { game }, id) => loadUnitFromGame(objectService, game.identifier.id, id),
        resolveAll: (objectService, { game, unit }) => loadOthersFromGame(objectService, game, unit),
      },
    ],
    buildInput: (_objectService, name, input, values) => {
      const target = getValueFromKey<UnitObject>(values, "targetId");
      return { name, ...input, target };
    },
  }),
  defineAction<UnitObjectInput, CaptureActionInput, CaptureActionResult>({
    name: CAPTURE_ACTION,
    scope: AppScope.Unit,
    arguments: [],
    buildInput: (objectService, name, input) => {
      const target = [...objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, input.game.identifier.id).values()].find((outpost) => samePosition(outpost.position, input.unit.position));
      return target && { name, ...input, target };
    },
  }),
  defineAction<UnitObjectInput, MoveActionInput, MoveActionResult>({
    name: MOVE_ACTION,
    scope: AppScope.Unit,
    arguments: [
      {
        key: "terrainId",
        many: true,
        resolve: (objectService, { game }, id) => loadTerrainFromGame(objectService, game.identifier.id, game.mapId, id),
        resolveAll: (objectService, { game }) => loadAllTerrainFromGame(objectService, game),
      },
    ],
    buildInput: (_objectService, name, input, values) => {
      const targets = getValueFromKey<(TerrainObject | OutpostObject)[]>(values, "terrainId");
      return { name, ...input, targets };
    },
  }),
  defineAction<UnitObjectInput, TransportActionInput, TransportActionResult>({
    name: TRANSPORT_ACTION,
    scope: AppScope.Unit,
    arguments: [
      {
        key: "targetId",
        resolve: (objectService, { game }, id) => loadUnitFromGame(objectService, game.identifier.id, id),
        resolveAll: (objectService, { game, unit }) => loadLoadedFromUnit(objectService, game, unit),
      },
      {
        key: "terrainId",
        resolve: (objectService, { game }, id) => loadTerrainFromGame(objectService, game.identifier.id, game.mapId, id),
        resolveAll: (objectService, { game }) => loadAllTerrainFromGame(objectService, game),
      },
    ],
    buildInput: (_objectService, name, input, values) => {
      const target = getValueFromKey<UnitObject>(values, "targetId");
      const terrain = getValueFromKey<TerrainObject | OutpostObject>(values, "terrainId");
      return { name, ...input, target, terrain };
    },
  }),
  defineAction<UnitObjectInput, SupplyActionInput, SupplyActionResult>({
    name: SUPPLY_ACTION,
    scope: AppScope.Unit,
    arguments: [],
    buildInput: (_objectService, name, input) => ({ name, ...input }),
  }),
];

function defineAction<I extends ObjectInput, J extends ActionInput & I, R extends ActionResult>(
  route: ActionRoute<I, J, R>,
): ActionRoute<I, J, R> {
  return route;
}

function getValueFromKey<O extends ActionRouteValue>(values: ActionRouteValueEntry<any>[], key: string): O {
  return values.find((value) => value.key === key)!.value;
}

function getChainFromName(name: string): ActionRouteChain<ActionResult & GameObjectInput> {
  return {
    buildInput: (objectService, { game }) => {
      const saved = objectService.load<GameObject>(AppScope.Game, game.identifier);
      return saved && { name, game: saved };
    },
  };
}

function loadUnitFromGame(objectService: ObjectService, gameId: string, id: string): UnitObject | undefined {
  return objectService.load<UnitObject>(AppScope.Unit, { id, gameId });
}

function loadOthersFromGame(objectService: ObjectService, game: GameObject, unit: UnitObject): UnitObject[] {
  return [...objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ identifier }) => identifier.id !== unit.identifier.id);
}

function loadTerrainFromGame(objectService: ObjectService, gameId: string, mapId: string, id: string): TerrainObject | OutpostObject | undefined {
  return objectService.load<TerrainObject>(AppScope.Terrain, { id, mapId }) ?? objectService.load<OutpostObject>(AppScope.Outpost, { id, gameId });
}

function loadAllTerrainFromGame(objectService: ObjectService, game: GameObject): (TerrainObject | OutpostObject)[] {
  return [
    ...[...objectService.loadAll<TerrainObject>(AppScope.Terrain).values()].filter(({ identifier }) => identifier.mapId === game.mapId),
    ...objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values(),
  ];
}

function loadLoadedFromUnit(objectService: ObjectService, game: GameObject, unit: UnitObject): UnitObject[] {
  const transport = unit.transportId && objectService.load<TransportObject>(AppScope.Transport, { id: unit.transportId, gameId: game.identifier.id, unitId: unit.identifier.id });
  const unitIds = transport ? transport.unitIds : [];
  return [...objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ identifier }) => unitIds.includes(identifier.id));
}
