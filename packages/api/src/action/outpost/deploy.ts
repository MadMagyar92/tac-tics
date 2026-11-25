import { DefinitionKey } from "../../definition";
import { MovementObject, OffenseObject, PlayerObject, TransportObject, UnitObject } from "../../object";
import { ActionOutput, ActionPlan, ActionResult, OutpostActionInput } from "../app";

export type DeployActionInput = OutpostActionInput & {
  target: DefinitionKey;
};

export type DeployActionPlan = ActionPlan & {
  player: PlayerObject;
  unit: UnitObject;
  movement: MovementObject;
  offenses: OffenseObject[];
  transport: TransportObject | undefined;
  cost: number;
};

export type DeployActionResult = ActionResult & {
  player: PlayerObject;
  unit: UnitObject;
  movement: MovementObject;
  offenses: OffenseObject[];
  transport: TransportObject | undefined;
};

export type DeployActionOutput = ActionOutput & DeployActionResult;
