import { LoseUnitsActionHandlerImpl } from "./lose-units";

export const LOSE_FUEL_ACTION = "lose-fuel";

export class LoseFuelActionHandlerImpl extends LoseUnitsActionHandlerImpl {
  getName(): string {
    return LOSE_FUEL_ACTION;
  }
};
