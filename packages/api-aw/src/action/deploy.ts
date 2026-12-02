import type { ActionInput, ActionPlan, ActionResult, DefinitionKey } from "@tac-tics/api";
import type { AttackObject } from "../object/action/attack";
import type { MoveObject } from "../object/action/move";
import type { SupplyObject } from "../object/action/supply";
import type { TransportObject } from "../object/action/transport";
import type { OutpostObjectInput } from "../object/outpost";
import type { PlayerObject } from "../object/player";
import type { UnitObject } from "../object/unit";

export type DeployActionInput = ActionInput & OutpostObjectInput & {
  target: DefinitionKey;
};

export type DeployActionPlan = ActionPlan & {
  player: PlayerObject;
  unit: UnitObject;
  move: MoveObject;
  attacks: AttackObject[];
  transport: TransportObject | undefined;
  supply: SupplyObject | undefined;
  cost: number;
};

export type DeployActionResult = ActionResult & {
  player: PlayerObject;
  unit: UnitObject;
  move: MoveObject;
  attacks: AttackObject[];
  transport: TransportObject | undefined;
  supply: SupplyObject | undefined;
};
