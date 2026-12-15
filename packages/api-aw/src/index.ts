export {
  type AttackActionInput,
  type AttackActionPlan,
  type AttackActionResult,
} from "./action/command/attack";
export {
  type CaptureActionInput,
  type CaptureActionPlan,
  type CaptureActionResult,
} from "./action/command/capture";
export {
  type JoinActionInput,
  type JoinActionPlan,
  type JoinActionResult,
} from "./action/command/join";
export {
  type LoadActionInput,
  type LoadActionPlan,
  type LoadActionResult,
} from "./action/command/load";
export {
  type MoveActionInput,
  type MoveActionPlan,
  type MoveActionResult,
} from "./action/command/move";
export {
  type StealthActionInput,
  type StealthActionPlan,
  type StealthActionResult,
} from "./action/command/stealth";
export {
  type SupplyActionInput,
  type SupplyActionPlan,
  type SupplyActionResult,
} from "./action/command/supply";
export {
  type TransportActionInput,
  type TransportActionPlan,
  type TransportActionResult,
} from "./action/command/transport";
export {
  type WaitActionInput,
  type WaitActionPlan,
  type WaitActionResult,
} from "./action/command/wait";
export {
  type DeployActionInput,
  type DeployActionPlan,
  type DeployActionResult,
} from "./action/deploy";
export {
  type EndTurnActionInput,
  type EndTurnActionPlan,
  type EndTurnActionResult,
} from "./action/end-turn";
export {
  type NewGameActionInput,
  type NewGameActionPlan,
  type NewGameActionResult,
} from "./action/new-game";
export {
  type NewMapActionInput,
  type NewMapActionPlan,
  type NewMapActionResult,
} from "./action/new-map";
export {
  type SaveGameActionInput,
  type SaveGameActionPlan,
  type SaveGameActionResult,
} from "./action/passive/save-game";
export {
  type StartTurnActionInput,
  type StartTurnActionPlan,
  type StartTurnActionResult,
} from "./action/passive/start-turn";
export {
  type ResignActionInput,
  type ResignActionPlan,
  type ResignActionResult,
} from "./action/resign";
export {
  type ShutdownActionInput,
  type ShutdownActionPlan,
  type ShutdownActionResult,
} from "./action/shutdown";
export {
  type AddFundsActionInput,
  type AddFundsActionPlan,
  type AddFundsActionResult,
} from "./action/sub/add-funds";
export {
  type AttackActionSubPlan,
  type AttackActionSubResult,
} from "./action/sub/attack";
export {
  type CaptureActionSubPlan,
  type CaptureActionSubResult,
} from "./action/sub/capture";
export {
  type EndGameActionInput,
  type EndGameActionPlan,
  type EndGameActionResult,
} from "./action/sub/end-game";
export {
  type EndTurnActionSubPlan,
  type EndTurnActionSubResult,
} from "./action/sub/end-turn";
export {
  type LoseHeadquartersActionInput,
  type LoseHeadquartersActionPlan,
  type LoseHeadquartersActionResult,
} from "./action/sub/lose-headquarters";
export {
  type LoseTurnsActionInput,
  type LoseTurnsActionPlan,
  type LoseTurnsActionResult,
} from "./action/sub/lose-turns";
export {
  type LoseUnitsActionInput,
  type LoseUnitsActionPlan,
  type LoseUnitsActionResult,
} from "./action/sub/lose-units";
export {
  type RepairAllActionInput,
  type RepairAllActionPlan,
  type RepairAllActionResult,
} from "./action/sub/repair-all";
export {
  type SaveAllActionInput,
  type SaveAllActionPlan,
  type SaveAllActionResult,
} from "./action/sub/save-all";
export {
  type SpendFuelActionInput,
  type SpendFuelActionPlan,
  type SpendFuelActionResult,
} from "./action/sub/spend-fuel";
export {
  type SupplyAllActionInput,
  type SupplyAllActionPlan,
  type SupplyAllActionResult,
} from "./action/sub/supply-all";
export {
  type AttackDamageDefinition,
  type AttackDefinition,
} from "./definition/action/attack";
export {
  type CaptureAllowedDefinition,
  type CaptureDefinition,
} from "./definition/action/capture";
export {
  type DeployAllowedDefinition,
  type DeployDefinition,
} from "./definition/action/deploy";
export {
  type MoveCostDefinition,
  type MoveDefinition,
} from "./definition/action/move";
export {
  type StealthAllowedDefinition,
  type StealthDefinition,
} from "./definition/action/stealth";
export {
  type SupplyAllowedDefinition,
  type SupplyDefinition,
} from "./definition/action/supply";
export {
  type TransportAllowedDefinition,
  type TransportDefinition,
} from "./definition/action/transport";
export {
  type GameDefinition,
} from "./definition/game";
export {
  type MapDefinition,
  type MapOutpostDefinition,
  type MapTerrainDefinition,
  type MapUnitDefinition,
} from "./definition/map";
export {
  type OutpostDefinition,
} from "./definition/outpost";
export {
  type PlayerDefinition,
} from "./definition/player";
export {
  type TeamDefinition,
} from "./definition/team";
export {
  type TerrainDefinition,
} from "./definition/terrain";
export {
  type UnitDefinition,
} from "./definition/unit";
export {
  type WinDefinition,
} from "./definition/win";
export {
  type AttackObject,
} from "./object/action/attack";
export {
  type CaptureObject,
} from "./object/action/capture";
export {
  type DeployObject,
} from "./object/action/deploy";
export {
  type MoveObject,
} from "./object/action/move";
export {
  type StealthObject,
} from "./object/action/stealth";
export {
  type SupplyObject,
} from "./object/action/supply";
export {
  type TransportObject,
} from "./object/action/transport";
export {
  type GameObject,
  type GameObjectInput,
  type GameReferenceId,
} from "./object/game";
export {
  type MapObject,
  type MapObjectInput,
  type MapReferenceId,
} from "./object/map";
export {
  type OutpostObject,
  type OutpostObjectInput,
  type OutpostReferenceId,
} from "./object/outpost";
export {
  type PlayerObject,
} from "./object/player";
export {
  type TeamObject,
} from "./object/team";
export {
  type TerrainObject,
  type TerrainReferenceId,
} from "./object/terrain";
export {
  type UnitObject,
  type UnitObjectInput,
  type UnitReferenceId,
} from "./object/unit";
export {
  type WinObject,
} from "./object/win";
export {
  AppScope,
} from "./scopes";
