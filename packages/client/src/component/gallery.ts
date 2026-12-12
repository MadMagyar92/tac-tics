import type { OutpostObject, TerrainObject, UnitObject } from "@tac-tics/api-aw";
import { type Links, NEUTRAL_COLOR, NO_LINKS, OUTPOST_NAMES, TERRAIN_NAMES, UNIT_NAMES, getPlayerColor } from "../sprite.js";
import { TacOutpostElement } from "./outpost.js";
import { TacTerrainElement } from "./terrain.js";
import { TacUnitElement } from "./unit.js";

const GALLERY_STYLE = `
  :host { display: block; --tac-square-size: 48px; font: 13px/1.4 system-ui, sans-serif; color: #e8ecf2; }
  h2 { font-size: 15px; margin: 18px 0 8px; }
  .row { display: flex; flex-wrap: wrap; gap: 10px; }
  figure { margin: 0; display: grid; justify-items: center; align-content: start; gap: 4px; width: calc(var(--tac-square-size) + 36px); }
  figure > :first-child { width: var(--tac-square-size); height: var(--tac-square-size); }
  figcaption { color: #b9c2cf; font-size: 12px; text-align: center; overflow-wrap: anywhere; }
`;

const ARMIES = ["orange-star", "blue-moon", "green-earth", "yellow-comet", "black-hole"];

const PATH_NAMES = ["road", "bridge", "river"];

const PATHS: [string, Links][] = [
  ["alone", NO_LINKS],
  ["north–south", { north: true, east: false, south: true, west: false }],
  ["corner", { north: false, east: true, south: true, west: false }],
  ["cross", { north: true, east: true, south: true, west: true }],
];

/**
 * `<tac-gallery>`: every sprite of the client on one page, to check how they look without a game: each terrain, with roads, bridges and rivers in each way they
 * join, each outpost neutral and in each army's color, and each unit in each army's color, with one damaged, one that has acted and one in stealth.
 *
 * It draws itself once, when it is first connected, from made-up objects that no server holds.
 */
export class TacGalleryElement extends HTMLElement {
  connectedCallback(): void {
    if (this.shadowRoot) {
      return;
    }
    const style = document.createElement("style");
    style.textContent = GALLERY_STYLE;
    this.attachShadow({ mode: "open" }).append(style, ...this.createTerrainSection(), ...this.createOutpostSection(), ...this.createUnitSection());
  }

  private createTerrainSection(): HTMLElement[] {
    const figures = TERRAIN_NAMES.flatMap((name) => {
      const ways: [string, Links][] = PATH_NAMES.includes(name) ? PATHS.map(([way, links]) => [`${name}, ${way}`, links]) : [[name, NO_LINKS]];
      return ways.map(([caption, links]) => {
        const element = new TacTerrainElement();
        element.setTerrain(createTerrain(name), links);
        return createFigure(element, caption);
      });
    });
    return [createHeading("Terrain"), createRow(figures)];
  }

  private createOutpostSection(): HTMLElement[] {
    const figures = OUTPOST_NAMES.flatMap((name) =>
      [undefined, ...ARMIES].map((army, order) => {
        const element = new TacOutpostElement();
        element.setOutpost(createOutpost(name), army ? getPlayerColor(army, order - 1) : NEUTRAL_COLOR);
        return createFigure(element, `${name}, ${army ?? "neutral"}`);
      }),
    );
    return [createHeading("Outposts"), createRow(figures)];
  }

  private createUnitSection(): HTMLElement[] {
    const figures = UNIT_NAMES.flatMap((name) =>
      ARMIES.map((army, order) => {
        const element = new TacUnitElement();
        element.setUnit(createUnit(name, order === 1 ? 40 : 100, order === 2, order === 4), getPlayerColor(army, order));
        return createFigure(element, `${name}, ${army}`);
      }),
    );
    return [createHeading("Units: blue-moon damaged, green-earth acted, black-hole in stealth"), createRow(figures)];
  }
}

function createTerrain(name: string): TerrainObject {
  return { identifier: { id: name, mapId: "gallery" }, definition: { scope: "terrain", name }, position: { x: 0, y: 0 } };
}

function createOutpost(name: string): OutpostObject {
  return { identifier: { id: name, gameId: "gallery" }, definition: { scope: "outpost", name }, position: { x: 0, y: 0 }, playerId: undefined, deployId: undefined };
}

function createUnit(name: string, health: number, acted: boolean, stealthy: boolean): UnitObject {
  return {
    identifier: { id: name, gameId: "gallery" },
    definition: { scope: "unit", name },
    position: { x: 0, y: 0 },
    moved: acted,
    acted,
    health,
    playerId: "gallery",
    moveId: "gallery",
    attackIds: [],
    transportId: undefined,
    captureId: undefined,
    supplyId: undefined,
    stealthId: stealthy ? "gallery" : undefined,
  };
}

function createHeading(text: string): HTMLElement {
  const heading = document.createElement("h2");
  heading.textContent = text;
  return heading;
}

function createRow(figures: HTMLElement[]): HTMLElement {
  const row = document.createElement("div");
  row.className = "row";
  row.append(...figures);
  return row;
}

function createFigure(sprite: HTMLElement, caption: string): HTMLElement {
  const figure = document.createElement("figure");
  const text = document.createElement("figcaption");
  text.textContent = caption;
  figure.append(sprite, text);
  return figure;
}
