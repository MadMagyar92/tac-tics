import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { AttackObject } from "../../object/action/attack";
import type { MoveObject } from "../../object/action/move";
import type { GameObjectInput } from "../../object/game";
import type { PlayerObject } from "../../object/player";
import type { UnitObject } from "../../object/unit";

export type RepairAllActionInput = ActionInput & GameObjectInput;

export type RepairAllActionPlan = ActionPlan & {
  player: PlayerObject;
  repairs: UnitObject[];
  costs: number[];
  moves: MoveObject[];
  fuels: number[];
  attacks: AttackObject[];
  ammos: number[];
};

export type RepairAllActionResult = ActionResult & {
  player: PlayerObject;
  units: UnitObject[];
  moves: MoveObject[];
  attacks: AttackObject[];
};
