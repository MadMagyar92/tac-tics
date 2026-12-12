import type { UnitObject } from "@tac-tics/api-aw";
import { getUnitSprite } from "../sprite.js";
import { TacSpriteElement } from "./sprite.js";

/**
 * `<tac-unit>`: a unit, drawn as a badge in the color of its player, with the icon and label of its kind and its health once it is damaged.
 *
 * A unit that has acted this turn carries the `acted` attribute, and is drawn greyed out until its player's next turn. A unit in stealth, such as a dived
 * sub, carries the `stealthy` attribute, and is drawn see-through.
 */
export class TacUnitElement extends TacSpriteElement {
  private unit: UnitObject | undefined;

  /**
   * Show a unit, in place of any the element showed before.
   * The element is named after the unit's definition in `data-name`, for styling and for tests.
   *
   * @param unit the unit to show
   * @param color the color of its player
   */
  setUnit(unit: UnitObject, color: string): void {
    this.unit = unit;
    this.dataset.name = unit.definition.name;
    this.toggleAttribute("acted", unit.acted);
    this.toggleAttribute("stealthy", unit.stealthId !== undefined);
    this.renderSprite(getUnitSprite(unit.definition.name, color, unit.health));
  }

  /**
   * Get the unit the element shows.
   * It is `undefined` until the element is given a unit.
   *
   * @returns the unit, if any
   */
  getUnit(): UnitObject | undefined {
    return this.unit;
  }
}
