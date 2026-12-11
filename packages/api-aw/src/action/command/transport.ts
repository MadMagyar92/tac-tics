import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { TransportObject } from "../../object/action/transport";
import type { OutpostObject } from "../../object/outpost";
import type { TerrainObject } from "../../object/terrain";
import type { UnitObject, UnitObjectInput } from "../../object/unit";

export type TransportActionInput = ActionInput & UnitObjectInput & {
  target: UnitObject;
  terrain: TerrainObject | OutpostObject;
};

export type TransportActionPlan = ActionPlan & {
  unit: UnitObject;
  target: UnitObject;
  terrain: TerrainObject | OutpostObject;
  transport: TransportObject;
};

export type TransportActionResult = ActionResult & {
  unit: UnitObject;
  target: UnitObject;
  transport: TransportObject;
};
