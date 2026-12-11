import { TacGalleryElement } from "./component/gallery.js";
import { TacGameElement } from "./component/game.js";
import { TacOutpostElement } from "./component/outpost.js";
import { TacSquareElement } from "./component/square.js";
import { TacTerrainElement } from "./component/terrain.js";
import { TacUnitElement } from "./component/unit.js";

const ELEMENTS: [string, CustomElementConstructor][] = [
  ["tac-terrain", TacTerrainElement],
  ["tac-outpost", TacOutpostElement],
  ["tac-unit", TacUnitElement],
  ["tac-square", TacSquareElement],
  ["tac-game", TacGameElement],
  ["tac-gallery", TacGalleryElement],
];

for (const [name, element] of ELEMENTS) {
  if (!customElements.get(name)) {
    customElements.define(name, element);
  }
}

export { TacGalleryElement } from "./component/gallery.js";
export { TacGameElement } from "./component/game.js";
export { TacOutpostElement } from "./component/outpost.js";
export { TacSquareElement } from "./component/square.js";
export { TacSpriteElement } from "./component/sprite.js";
export { TacTerrainElement } from "./component/terrain.js";
export { TacUnitElement } from "./component/unit.js";
export { getRowsFromObjects, type Position, type Square } from "./grid.js";
export { type GameState, loadGameFromServer } from "./server.js";
export { type Links, getOutpostSprite, getPlayerColor, getTerrainSprite, getUnitSprite } from "./sprite.js";
