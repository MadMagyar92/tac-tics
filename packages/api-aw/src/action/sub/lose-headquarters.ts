import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObject, GameObjectInput } from "../../object/game";
import type { OutpostObject } from "../../object/outpost";
import type { PlayerObject } from "../../object/player";
import type { UnitObject } from "../../object/unit";
import type { WinObject } from "../../object/win";

export type LoseHeadquartersActionInput = ActionInput & GameObjectInput & {
  playerId: string;
};

export type LoseHeadquartersActionPlan = ActionPlan & {
  game: GameObject;
  playerId: string;
  players: PlayerObject[];
  units: UnitObject[];
  outposts: OutpostObject[];
  win: WinObject | undefined;
};

export type LoseHeadquartersActionResult = ActionResult & {
  game: GameObject;
  players: PlayerObject[];
  units: UnitObject[];
  outposts: OutpostObject[];
  win: WinObject | undefined;
};
