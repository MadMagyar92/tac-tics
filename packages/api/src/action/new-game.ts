import { DefinitionKey } from "../definition";
import { GameObject, MovementObject, OffenseObject, OutpostObject, PlayerObject, TransportObject, UnitObject } from "../object";
import { ActionInput, ActionOutput, ActionPlan, ActionResult } from "./app";

export type NewGameActionInput = ActionInput & {
  target: DefinitionKey;
  mapId: string;
};

export type NewGameActionPlan = ActionPlan & {
  game: GameObject;
  players: PlayerObject[];
  outposts: OutpostObject[];
  units: UnitObject[];
  movements: MovementObject[];
  offenses: OffenseObject[];
  transports: TransportObject[];
};

export type NewGameActionResult = ActionResult & {
  game: GameObject;
  players: PlayerObject[];
  outposts: OutpostObject[];
  units: UnitObject[];
  movements: MovementObject[];
  offenses: OffenseObject[];
  transports: TransportObject[];
};

export type NewGameActionOutput = ActionOutput & NewGameActionResult;
