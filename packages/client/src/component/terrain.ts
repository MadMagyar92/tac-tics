import type { TerrainObject } from "@tac-tics/api-aw";
import { type Links, getTerrainSprite } from "../sprite.js";
import { TacSpriteElement } from "./sprite.js";

/**
 * `<tac-terrain>`: a square of static terrain, such as a plain or a sea, drawn as the sprite of its definition.
 *
 * Roads, bridges and rivers are drawn toward the neighbors they join, so they run on from square to square.
 */
export class TacTerrainElement extends TacSpriteElement {
  private terrain: TerrainObject | undefined;

  /**
   * Show a square of terrain, in place of any the element showed before.
   * The element is named after the terrain's definition in `data-name`, for styling and for tests.
   *
   * @param terrain the terrain to show
   * @param links the sides of the square whose neighbors the terrain joins
   */
  setTerrain(terrain: TerrainObject, links: Links): void {
    this.terrain = terrain;
    this.dataset.name = terrain.definition.name;
    this.renderSprite(getTerrainSprite(terrain.definition.name, links));
  }

  /**
   * Get the terrain the element shows.
   * It is `undefined` until the element is given terrain.
   *
   * @returns the terrain, if any
   */
  getTerrain(): TerrainObject | undefined {
    return this.terrain;
  }
}
