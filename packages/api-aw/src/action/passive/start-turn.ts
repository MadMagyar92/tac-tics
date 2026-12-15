import type { ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";
import type { GameObjectInput } from "../../object/game";
import type { AddFundsActionPlan, AddFundsActionResult } from "../sub/add-funds";
import type { EndGameActionPlan, EndGameActionResult } from "../sub/end-game";
import type { LoseUnitsActionPlan, LoseUnitsActionResult } from "../sub/lose-units";
import type { RepairAllActionPlan, RepairAllActionResult } from "../sub/repair-all";
import type { SpendFuelActionPlan, SpendFuelActionResult } from "../sub/spend-fuel";
import type { SupplyAllActionPlan, SupplyAllActionResult } from "../sub/supply-all";

export type StartTurnActionInput = ActionInput & GameObjectInput;

export type StartTurnActionPlan = ActionPlan & {
  spendFuel: SpendFuelActionPlan;
  loseFuel: LoseUnitsActionPlan | undefined;
  endGame: EndGameActionPlan | undefined;
  addFunds: AddFundsActionPlan | undefined;
  repairAll: RepairAllActionPlan | undefined;
  supplyAll: SupplyAllActionPlan | undefined;
};

export type StartTurnActionResult = ActionResult & {
  spendFuel: SpendFuelActionResult;
  loseFuel: LoseUnitsActionResult | undefined;
  endGame: EndGameActionResult | undefined;
  addFunds: AddFundsActionResult | undefined;
  repairAll: RepairAllActionResult | undefined;
  supplyAll: SupplyAllActionResult | undefined;
};
