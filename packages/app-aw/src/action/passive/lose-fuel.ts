import { LoseUnitsActionHandler } from "./lose-units";

export const LOSE_FUEL_ACTION = "lose-fuel";

/**
 * Defeats the player whose last units run out of fuel and are destroyed at the start of their turn, right after their daily fuel is spent, as an attack that
 * destroys the last units of a player defeats them.
 *
 * It finds the players to defeat as the loss of units to an attack does, under a name of its own: the end of the turn that follows a defeat on the turn of the
 * defeated player cannot follow this one, since the daily fuel that this follows follows the end of a turn, and the passive actions would loop.
 */
export class LoseFuelActionHandler extends LoseUnitsActionHandler {
  getName(): string {
    return LOSE_FUEL_ACTION;
  }
};
