import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { MoveObject } from "../../object/action/move";
import type { GameObjectInput } from "../../object/game";
import type { UnitObject } from "../../object/unit";

export type SpendFuelActionInput = ActionInput & GameObjectInput;

export type SpendFuelActionPlan = ActionPlan & {
  moves: MoveObject[];
  fuels: number[];
  destroyed: UnitObject[];
};

export type SpendFuelActionResult = ActionResult & {
  moves: MoveObject[];
  destroyed: UnitObject[];
};
