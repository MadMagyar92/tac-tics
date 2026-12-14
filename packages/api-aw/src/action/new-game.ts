import type { ActionInput, ActionPlan, ActionResult, DefinitionKey } from "@tac-tics/api";
import type { AttackObject } from "../object/action/attack";
import type { DeployObject } from "../object/action/deploy";
import type { MoveObject } from "../object/action/move";
import type { SupplyObject } from "../object/action/supply";
import type { TransportObject } from "../object/action/transport";
import type { GameObject } from "../object/game";
import type { MapObjectInput } from "../object/map";
import type { OutpostObject } from "../object/outpost";
import type { PlayerObject } from "../object/player";
import type { TeamObject } from "../object/team";
import type { UnitObject } from "../object/unit";

export type NewGameActionInput = ActionInput & MapObjectInput & {
  target: DefinitionKey;
};

export type NewGameActionPlan = ActionPlan & {
  game: GameObject;
  players: PlayerObject[];
  teams: TeamObject[];
  outposts: OutpostObject[];
  deploys: DeployObject[];
  units: UnitObject[];
  moves: MoveObject[];
  attacks: AttackObject[];
  transports: TransportObject[];
  supplies: SupplyObject[];
};

export type NewGameActionResult = ActionResult & {
  game: GameObject;
  players: PlayerObject[];
  teams: TeamObject[];
  outposts: OutpostObject[];
  deploys: DeployObject[];
  units: UnitObject[];
  moves: MoveObject[];
  attacks: AttackObject[];
  transports: TransportObject[];
  supplies: SupplyObject[];
};
