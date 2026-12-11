import type { OutpostObject } from "@tac-tics/api-aw";
import { getOutpostSprite } from "../sprite.js";
import { TacSpriteElement } from "./sprite.js";

/**
 * `<tac-outpost>`: an outpost, such as a city or a factory, drawn as the sprite of its definition, in the color of the player who holds it.
 *
 * An outpost no player holds is drawn in the neutral color the game gives it.
 */
export class TacOutpostElement extends TacSpriteElement {
  private outpost: OutpostObject | undefined;

  /**
   * Show an outpost, in place of any the element showed before.
   * The element is named after the outpost's definition in `data-name`, for styling and for tests.
   *
   * @param outpost the outpost to show
   * @param color the color of the player who holds it, or the neutral color
   */
  setOutpost(outpost: OutpostObject, color: string): void {
    this.outpost = outpost;
    this.dataset.name = outpost.definition.name;
    this.renderSprite(getOutpostSprite(outpost.definition.name, color));
  }

  /**
   * Get the outpost the element shows.
   * It is `undefined` until the element is given an outpost.
   *
   * @returns the outpost, if any
   */
  getOutpost(): OutpostObject | undefined {
    return this.outpost;
  }
}
