import type { OutpostObject, UnitObject } from "@tac-tics/api-aw";
import type { Square } from "../grid.js";
import { NEUTRAL_COLOR } from "../sprite.js";
import { TacOutpostElement } from "./outpost.js";
import { TacTerrainElement } from "./terrain.js";
import { TacUnitElement } from "./unit.js";

const SQUARE_STYLE = `
  :host { display: grid; position: relative; cursor: pointer; }
  ::slotted(*) { grid-area: 1 / 1; }
  :host(:hover)::after, :host([selected])::after { content: ""; position: absolute; inset: 0; pointer-events: none; }
  :host(:hover)::after { background: rgb(255 255 255 / 0.18); }
  :host([selected])::after { box-shadow: inset 0 0 0 2px #ffffff, inset 0 0 0 3px #20262e; }
`;

/**
 * `<tac-square>`: one square of the grid of a game, which points to the `<tac-terrain>` or `<tac-outpost>` at its position and the `<tac-unit>` on it, if any.
 *
 * Both are its children, laid one over the other with the unit on top, and it makes them anew each time it is given a square.
 */
export class TacSquareElement extends HTMLElement {
  private square: Square | undefined;
  private ground: TacTerrainElement | TacOutpostElement | undefined;
  private unit: TacUnitElement | undefined;

  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${SQUARE_STYLE}</style><slot></slot>`;
  }

  /**
   * Show a square of the grid, with the components of the terrain or outpost at its position and of the unit on it.
   * Outposts and units take the color of their player from `colors`, and an outpost no player holds takes the neutral color.
   *
   * @param square the square to show
   * @param colors the color of each player, by the player's id
   */
  setSquare(square: Square, colors: ReadonlyMap<string, string>): void {
    this.square = square;
    this.ground = square.outpost ? this.createOutpost(square.outpost, colors) : this.createTerrain(square);
    this.unit = square.unit && this.createUnit(square.unit, colors);
    this.replaceChildren(...[this.ground, this.unit].filter((element) => element !== undefined));
  }

  private createOutpost(outpost: OutpostObject, colors: ReadonlyMap<string, string>): TacOutpostElement {
    const element = new TacOutpostElement();
    element.setOutpost(outpost, (outpost.playerId && colors.get(outpost.playerId)) || NEUTRAL_COLOR);
    return element;
  }

  private createTerrain({ terrain, links }: Square): TacTerrainElement | undefined {
    if (!terrain) {
      return undefined;
    }
    const element = new TacTerrainElement();
    element.setTerrain(terrain, links);
    return element;
  }

  private createUnit(unit: UnitObject, colors: ReadonlyMap<string, string>): TacUnitElement {
    const element = new TacUnitElement();
    element.setUnit(unit, colors.get(unit.playerId) ?? NEUTRAL_COLOR);
    return element;
  }

  /**
   * Get the square the element shows.
   * It is `undefined` until the element is given a square.
   *
   * @returns the square, if any
   */
  getSquare(): Square | undefined {
    return this.square;
  }

  /**
   * Get the component of the terrain or outpost at the square's position.
   * A position the map covers with neither has none.
   *
   * @returns the `<tac-terrain>` or `<tac-outpost>`, if any
   */
  getGround(): TacTerrainElement | TacOutpostElement | undefined {
    return this.ground;
  }

  /**
   * Get the component of the unit on the square.
   * A square no unit stands on has none.
   *
   * @returns the `<tac-unit>`, if any
   */
  getUnit(): TacUnitElement | undefined {
    return this.unit;
  }
}
