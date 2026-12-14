import type { PlayerObject, TeamObject, WinObject } from "@tac-tics/api-aw";
import { getRowsFromObjects, type Position, type Square } from "../grid.js";
import { type GameState, loadGameFromServer } from "../server.js";
import { getPlayerColor } from "../sprite.js";
import { TacSquareElement } from "./square.js";

const GAME_STYLE = `
  :host { display: inline-block; --tac-square-size: 40px; font: 14px/1.4 system-ui, sans-serif; color: #e8ecf2; }
  header, footer { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; padding: 8px 2px; min-height: 22px; }
  .day { font-weight: 700; letter-spacing: 0.02em; }
  .player { display: inline-flex; align-items: center; gap: 6px; opacity: 0.55; }
  .player.turn { opacity: 1; font-weight: 600; }
  .player.defeated { text-decoration: line-through; }
  .winner { font-weight: 700; color: #ffd166; }
  .swatch { width: 12px; height: 12px; border-radius: 3px; box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.35); }
  .grid { display: grid; grid-auto-rows: var(--tac-square-size); border: 3px solid #20262e; border-radius: 6px; overflow: hidden; background: #20262e; }
  footer { color: #b9c2cf; }
  .message { padding: 16px; color: #ffb4a8; }
`;

/**
 * `<tac-game>`: a game, drawn as the grid of the terrain and outposts of its map with its units on top, under a bar of the day and its players.
 *
 * It loads all it shows from the server in bulk whenever it is connected or its `game-id` or `server` attribute changes, and holds a `<tac-square>`
 * for each position of the grid. Clicking a square selects it and describes what is on it, below the grid, and the bar names the team of each player on one, strikes out defeated players and names the
 * winner of a game that is over, a player or the players of a team, or a draw.
 */
export class TacGameElement extends HTMLElement {
  static readonly observedAttributes = ["game-id", "server"];

  private state: GameState | undefined;
  private rows: TacSquareElement[][] = [];
  private selected: TacSquareElement | undefined;
  private requests = 0;
  private scheduled = false;

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback(): void {
    this.scheduleRefresh();
  }

  attributeChangedCallback(): void {
    if (this.isConnected) {
      this.scheduleRefresh();
    }
  }

  private scheduleRefresh(): void {
    if (this.scheduled) {
      return;
    }
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      void this.refresh();
    });
  }

  /**
   * Load the game of the `game-id` attribute from the server of the `server` attribute, or the page's own, and draw it anew.
   * A response that comes back after a newer refresh has begun is dropped, and a game that cannot be loaded is replaced by a message saying why.
   *
   * @returns once the game is drawn, or the message is
   */
  async refresh(): Promise<void> {
    const request = ++this.requests;
    const gameId = this.getAttribute("game-id");
    if (!gameId) {
      this.renderMessage("Set the game-id attribute to show a game.");
      return;
    }
    try {
      const state = await loadGameFromServer(this.getAttribute("server") ?? "", gameId);
      if (request === this.requests) {
        this.render(state);
      }
    } catch (error) {
      if (request === this.requests) {
        this.renderMessage(`The game could not be loaded: ${(error as Error).message}`);
      }
    }
  }

  private renderMessage(message: string): void {
    const paragraph = document.createElement("p");
    paragraph.className = "message";
    paragraph.textContent = message;
    this.state = undefined;
    this.rows = [];
    this.selected = undefined;
    this.shadowRoot!.replaceChildren(this.createStyle(), paragraph);
  }

  private createStyle(): HTMLStyleElement {
    const style = document.createElement("style");
    style.textContent = GAME_STYLE;
    return style;
  }

  private render(state: GameState): void {
    const colors = new Map(state.players.map(({ identifier, definition, order }) => [identifier.id, getPlayerColor(definition.name, order)]));
    const squares = getRowsFromObjects(state.terrain, state.outposts, state.units);
    const grid = document.createElement("div");
    const footer = document.createElement("footer");
    this.state = state;
    this.selected = undefined;
    this.rows = squares.map((row) => row.map((square) => this.createSquare(square, colors)));
    grid.className = "grid";
    grid.part.add("grid");
    grid.style.gridTemplateColumns = `repeat(${squares[0]?.length ?? 0}, var(--tac-square-size))`;
    grid.append(...this.rows.flat());
    grid.addEventListener("click", (event) => this.selectSquare(event, footer));
    footer.textContent = "Click a square to see what is on it.";
    this.shadowRoot!.replaceChildren(this.createStyle(), this.createHeader(state, colors), grid, footer);
  }

  private createSquare(square: Square, colors: ReadonlyMap<string, string>): TacSquareElement {
    const element = new TacSquareElement();
    element.setSquare(square, colors);
    return element;
  }

  private createHeader({ game, players, teams, win }: GameState, colors: ReadonlyMap<string, string>): HTMLElement {
    const header = document.createElement("header");
    const day = document.createElement("span");
    day.className = "day";
    day.textContent = `Day ${game.turn + 1}`;
    const sorted = [...players].sort((a, b) => a.order - b.order);
    header.append(day, ...sorted.map((player) => this.createPlayer(player, colors, player.order === game.playerTurn, this.getTeamNameFromPlayer(teams, player.identifier.id))));
    if (win) {
      const banner = document.createElement("span");
      banner.className = "winner";
      banner.textContent = this.describeWin(win, sorted, teams);
      header.append(banner);
    }
    return header;
  }

  private createPlayer(player: PlayerObject, colors: ReadonlyMap<string, string>, isTurn: boolean, teamName: string | undefined): HTMLElement {
    const element = document.createElement("span");
    const swatch = document.createElement("span");
    element.className = isTurn ? "player turn" : "player";
    element.classList.toggle("defeated", player.defeated);
    swatch.className = "swatch";
    swatch.style.background = colors.get(player.identifier.id) ?? "";
    const label = teamName ? ` · team ${teamName}` : "";
    element.append(swatch, `${getTitleFromName(player.definition.name)}${label} · ${player.defeated ? "defeated" : `${player.funds} funds`}`);
    return element;
  }

  private getTeamNameFromPlayer(teams: TeamObject[], playerId: string): string | undefined {
    const index = teams.findIndex(({ playerIds }) => playerIds.includes(playerId));
    return index < 0 ? undefined : String.fromCharCode("A".charCodeAt(0) + index);
  }

  private describeWin(win: WinObject, players: PlayerObject[], teams: TeamObject[]): string {
    const winnerIds = teams.find(({ identifier }) => identifier.id === win.teamId)?.playerIds ?? (win.playerId ? [win.playerId] : []);
    const winners = players.filter(({ identifier }) => winnerIds.includes(identifier.id)).map(({ definition }) => getTitleFromName(definition.name));
    if (winners.length === 0) {
      return "Draw";
    }
    return winners.length === 1 ? `${winners[0]} wins` : `${winners.join(" and ")} win`;
  }

  private selectSquare(event: Event, footer: HTMLElement): void {
    const square = event.composedPath().find((target): target is TacSquareElement => target instanceof TacSquareElement);
    const shown = square?.getSquare();
    if (!square || !shown) {
      return;
    }
    this.selected?.removeAttribute("selected");
    this.selected = square;
    square.setAttribute("selected", "");
    footer.textContent = this.describeSquare(shown);
  }

  private describeSquare({ position, terrain, outpost, unit }: Square): string {
    const ground = outpost ?? terrain;
    const place = `${ground ? getTitleFromName(ground.definition.name) : "Nothing"} at (${position.x}, ${position.y})`;
    const holder = outpost ? `, held by ${this.getPlayerTitleFromId(outpost.playerId)}` : "";
    const occupant = unit ? ` · ${getTitleFromName(unit.definition.name)} of ${this.getPlayerTitleFromId(unit.playerId)}, ${unit.health} health${unit.acted ? ", acted" : ""}${unit.stealthId ? ", in stealth" : ""}` : "";
    return place + holder + occupant;
  }

  private getPlayerTitleFromId(playerId: string | undefined): string {
    const player = this.state?.players.find(({ identifier }) => identifier.id === playerId);
    return player ? getTitleFromName(player.definition.name) : "no one";
  }

  /**
   * Get the game, players, terrain, outposts and units the element last loaded.
   * It is `undefined` until a game is loaded, and once a game cannot be.
   *
   * @returns the state of the game, if any
   */
  getState(): GameState | undefined {
    return this.state;
  }

  /**
   * Get the `<tac-square>` at a position of the grid.
   * A position off the grid has none.
   *
   * @param position the position of the square
   * @returns the square, if any
   */
  getSquareAt({ x, y }: Position): TacSquareElement | undefined {
    return this.rows[y]?.[x];
  }
}

function getTitleFromName(name: string): string {
  return name.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}
