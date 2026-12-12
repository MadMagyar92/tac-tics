const SPRITE_STYLE = `
  :host { display: block; width: 100%; height: 100%; }
  svg { display: block; width: 100%; height: 100%; }
  :host([acted]) svg { filter: saturate(0.35) brightness(0.75); }
  :host([stealthy]) svg { opacity: 0.5; }
`;

/**
 * A picture on a square of the grid: a web component whose shadow root holds one sprite, scaled to fill the element.
 *
 * Terrain, outposts and units each extend it, and draw the sprite of the object they are given each time they are given one.
 */
export abstract class TacSpriteElement extends HTMLElement {
  /**
   * Replace the sprite the element shows.
   * The sprite is SVG markup from the sprite module, never text from the server.
   *
   * @param sprite the `<svg>` to show
   */
  protected renderSprite(sprite: string): void {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${SPRITE_STYLE}</style>${sprite}`;
  }
}
