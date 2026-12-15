import type { BaseObject, Definition, DefinitionKey, DefinitionService, Id, ObjectService } from "@tac-tics/api";
import type { GameObject, LoseHeadquartersActionInput, LoseUnitsActionInput, OutpostDefinition, OutpostObject, PlayerObject, TeamObject, UnitObject, WinObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { LOSE_FUEL_ACTION, LoseFuelActionHandlerImpl } from "../lose-fuel";
import { LOSE_HEADQUARTERS_ACTION, LoseHeadquartersActionHandlerImpl } from "../lose-headquarters";
import { LOSE_UNITS_ACTION, LoseUnitsActionHandlerImpl } from "../lose-units";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const outpostDefinition = (name: string, headquarters: boolean): OutpostDefinition => ({
  definition: key("outpost", name),
  defense: 3,
  headquarters,
  deploy: undefined,
  repair: undefined,
});

const definitions: Definition[] = [outpostDefinition("headquarters", true), outpostDefinition("city", false)];

const game = (): GameObject => ({ identifier: { id: "g1" }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1", winId: undefined });

const player = (id: string, order: number): PlayerObject => ({ identifier: { id, gameId: "g1" }, definition: key("player", "orange-star"), order, funds: 0, defeated: false });

/** The unit `id` of `playerId`, with the move "move-<id>". */
const unitOf = (id: string, playerId: string): UnitObject => ({
  identifier: { id, gameId: "g1" },
  definition: key("unit", "infantry"),
  position: { x: 0, y: 0 },
  moved: false,
  acted: false,
  health: 100,
  playerId,
  moveId: `move-${id}`,
  attackIds: [],
  transportId: undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId: undefined,
});

/** The outpost `id` of the kind `name`, held by `playerId`. */
const outpostOf = (id: string, name: string, playerId: string | undefined): OutpostObject => ({
  identifier: { id, gameId: "g1" },
  definition: key("outpost", name),
  position: { x: 0, y: 0 },
  playerId,
  deployId: undefined,
});

/**
 * An object service that holds `players`, `units`, `outposts` and `teams`, none by default, and a definition service that knows `definitions`. It remembers every save and delete, as
 * "save game" or "delete unit:u1", in order, and every object saved.
 */
function createServices(players: PlayerObject[], units: UnitObject[], outposts: OutpostObject[], teams: TeamObject[] = []) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const definitionService: DefinitionService = {
    get<D extends Definition>({ scope, name }: DefinitionKey): D | undefined {
      return known.get(`${scope}:${name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };
  const calls: string[] = [];
  const saved: BaseObject<Id>[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      const objects: BaseObject<Id>[] = scope === "player" ? players : scope === "unit" ? units : scope === "outpost" ? outposts : scope === "team" ? teams : scope === "win" ? [] : unexpected(`loadAllFromGame in the scope "${scope}"`);
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load: (scope) => unexpected(`load in the scope "${scope}"`),
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      calls.push(`delete ${scope}:${identifier.id}`);
      return undefined;
    },
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      calls.push(`save ${scope}`);
      saved.push(object);
      return object.identifier;
    },
  };
  return { objectService, definitionService, calls, saved };
}

const loseUnits = (...playerIds: string[]): LoseUnitsActionInput => ({ name: LOSE_UNITS_ACTION, game: game(), playerIds });

const loseHeadquarters = (playerId: string): LoseHeadquartersActionInput => ({ name: LOSE_HEADQUARTERS_ACTION, game: game(), playerId });

const defeated = (defeatedPlayer: PlayerObject): PlayerObject => ({ ...defeatedPlayer, defeated: true });

/** The first win of the game, by the win condition `name`, for `playerId`, or for the team `teamId` in a game of teams. */
const winOf = (name: string, reason: string, playerId: string | undefined, teamId?: string): WinObject => ({ identifier: { id: "win-1", gameId: "g1" }, definition: key("win", name), playerId, teamId, turn: 0, reason });

/** The team `id` of the game, with the players of `playerIds` on it. */
const teamOf = (id: string, playerIds: string[]): TeamObject => ({ identifier: { id, gameId: "g1" }, definition: key("team", "2-player"), playerIds });

describe("LoseUnitsActionHandlerImpl", () => {
  const twoPlayers = [player("p1", 0), player("p2", 1)];

  it("defeats a player the attack left with no units: they are flagged as defeated, their outposts are left to no player, and the player left is named the winner, though the end of the game records the win", () => {
    const services = createServices(twoPlayers, [unitOf("u1", "p1")], [outpostOf("o1", "city", "p2"), outpostOf("o2", "city", "p1")]);
    const handler = new LoseUnitsActionHandlerImpl(services.objectService);

    const result = executePlan(handler, handler.plan(loseUnits("p2"))!);

    expect(result).toEqual({
      name: LOSE_UNITS_ACTION,
      game: game(),
      players: [defeated(player("p2", 1))],
      outposts: [outpostOf("o1", "city", undefined)],
      win: winOf("units", LOSE_UNITS_ACTION, "p1"),
    });
    expect(services.calls).toEqual(["save outpost", "save player"]);
  });

  it("defeats both sides of an attack that leaves both with no units, and names the player left the winner", () => {
    const services = createServices([...twoPlayers, player("p3", 2)], [unitOf("u3", "p3")], []);
    const handler = new LoseUnitsActionHandlerImpl(services.objectService);

    const result = handler.preview(handler.plan(loseUnits("p1", "p2"))!);

    expect(result).toMatchObject({ players: [defeated(player("p1", 0)), defeated(player("p2", 1))], win: winOf("units", LOSE_UNITS_ACTION, "p3") });
  });

  it("defeats no player who still has a unit, nor one the attack took no unit from, even one with no units", () => {
    const services = createServices(twoPlayers, [unitOf("u1", "p1")], []);
    const handler = new LoseUnitsActionHandlerImpl(services.objectService);

    expect(handler.plan(loseUnits("p1"))).toBeUndefined();
    expect(handler.plan(loseUnits())).toBeUndefined();
  });

  it("skips the players already defeated", () => {
    const services = createServices([player("p1", 0), defeated(player("p2", 1))], [unitOf("u1", "p1")], []);
    const handler = new LoseUnitsActionHandlerImpl(services.objectService);

    expect(handler.plan(loseUnits("p2"))).toBeUndefined();
  });

  it("names no winner while more than one player is left undefeated", () => {
    const services = createServices([...twoPlayers, player("p3", 2)], [unitOf("u1", "p1"), unitOf("u3", "p3")], []);
    const handler = new LoseUnitsActionHandlerImpl(services.objectService);

    const result = executePlan(handler, handler.plan(loseUnits("p2"))!);

    expect(result.players).toEqual([defeated(player("p2", 1))]);
    expect(result.game.winId).toBeUndefined();
    expect(result.win).toBeUndefined();
  });

  it("names the team of the players left the winner once they are all on it, which shares the win with its defeated players", () => {
    const services = createServices([...twoPlayers, player("p3", 2)], [unitOf("u3", "p3")], [], [teamOf("team-1", ["p1", "p3"]), teamOf("team-2", ["p2"])]);
    const handler = new LoseUnitsActionHandlerImpl(services.objectService);

    const result = executePlan(handler, handler.plan(loseUnits("p1", "p2"))!);

    expect(result).toMatchObject({ players: [defeated(player("p1", 0)), defeated(player("p2", 1))], win: winOf("units", LOSE_UNITS_ACTION, undefined, "team-1") });
  });

  it("names no winner while players on more than one team are left undefeated", () => {
    const players = [...twoPlayers, player("p3", 2), player("p4", 3)];
    const services = createServices(players, [unitOf("u1", "p1"), unitOf("u2", "p2"), unitOf("u4", "p4")], [], [teamOf("team-1", ["p1", "p3"]), teamOf("team-2", ["p2", "p4"])]);
    const handler = new LoseUnitsActionHandlerImpl(services.objectService);

    const result = executePlan(handler, handler.plan(loseUnits("p3"))!);

    expect(result).toMatchObject({ players: [defeated(player("p3", 2))], win: undefined });
  });

  it("previews the defeat, and saves nothing", () => {
    const services = createServices(twoPlayers, [], []);
    const handler = new LoseUnitsActionHandlerImpl(services.objectService);
    const plan = handler.plan(loseUnits("p2"))!;

    expect(handler.preview(plan)).toEqual(handler.preview(plan));
    expect(services.calls).toEqual([]);
  });
});

describe("LoseFuelActionHandlerImpl", () => {
  it("defeats a player left with no units as the loss of units to an attack does, under its own name", () => {
    const services = createServices([player("p1", 0), player("p2", 1)], [unitOf("u2", "p2")], []);
    const handler = new LoseFuelActionHandlerImpl(services.objectService);

    const result = executePlan(handler, handler.plan({ ...loseUnits("p1"), name: LOSE_FUEL_ACTION })!);

    expect(handler.getName()).toBe(LOSE_FUEL_ACTION);
    expect(result).toMatchObject({ name: LOSE_FUEL_ACTION, players: [defeated(player("p1", 0))], win: winOf("units", LOSE_FUEL_ACTION, "p2") });
  });
});

describe("LoseHeadquartersActionHandlerImpl", () => {
  const twoPlayers = [player("p1", 0), player("p2", 1)];

  it("defeats a player left with no headquarters: they are flagged as defeated, their units go with everything each holds, the capturer gets their outposts, and is named the winner, though the end of the game records the win", () => {
    const outposts = [outpostOf("hq1", "headquarters", "p1"), outpostOf("hq2", "headquarters", "p1"), outpostOf("o2", "city", "p2")];
    const services = createServices(twoPlayers, [unitOf("u1", "p1"), unitOf("u2", "p2")], outposts);
    const handler = new LoseHeadquartersActionHandlerImpl(services.objectService, services.definitionService);

    const result = executePlan(handler, handler.plan(loseHeadquarters("p1"))!);

    expect(result).toEqual({
      name: LOSE_HEADQUARTERS_ACTION,
      game: game(),
      players: [defeated(player("p2", 1))],
      units: [unitOf("u2", "p2")],
      outposts: [outpostOf("o2", "city", "p1")],
      win: winOf("headquarters", LOSE_HEADQUARTERS_ACTION, "p1"),
    });
    expect(services.calls).toEqual(["delete unit:u2", "delete move:move-u2", "save outpost", "save player"]);
  });

  it("names no winner while more than one player is left undefeated, and gives the capturer the outposts of the defeated player alone", () => {
    const outposts = [outpostOf("hq1", "headquarters", "p1"), outpostOf("hq2", "headquarters", "p1"), outpostOf("o2", "city", "p2"), outpostOf("hq3", "headquarters", "p3"), outpostOf("o3", "city", "p3")];
    const services = createServices([...twoPlayers, player("p3", 2)], [], outposts);
    const handler = new LoseHeadquartersActionHandlerImpl(services.objectService, services.definitionService);

    const result = executePlan(handler, handler.plan(loseHeadquarters("p1"))!);

    expect(result).toMatchObject({ game: { winId: undefined }, players: [defeated(player("p2", 1))], outposts: [outpostOf("o2", "city", "p1")], win: undefined });
  });

  it("names the team of the capturer the winner once the players left are all on it", () => {
    const outposts = [outpostOf("hq1", "headquarters", "p1"), outpostOf("hq3", "headquarters", "p3"), outpostOf("o2", "city", "p2")];
    const services = createServices([...twoPlayers, player("p3", 2)], [], outposts, [teamOf("team-1", ["p1", "p3"]), teamOf("team-2", ["p2"])]);
    const handler = new LoseHeadquartersActionHandlerImpl(services.objectService, services.definitionService);

    const result = executePlan(handler, handler.plan(loseHeadquarters("p1"))!);

    expect(result).toMatchObject({ players: [defeated(player("p2", 1))], win: winOf("headquarters", LOSE_HEADQUARTERS_ACTION, undefined, "team-1") });
  });

  it("defeats no one while every player holds a headquarters, such as after the capture of an outpost that is none", () => {
    const services = createServices(twoPlayers, [], [outpostOf("hq1", "headquarters", "p1"), outpostOf("hq2", "headquarters", "p2"), outpostOf("o2", "city", "p1")]);
    const handler = new LoseHeadquartersActionHandlerImpl(services.objectService, services.definitionService);

    expect(handler.plan(loseHeadquarters("p1"))).toBeUndefined();
  });

  it("skips the players already defeated", () => {
    const services = createServices([player("p1", 0), defeated(player("p2", 1))], [], [outpostOf("hq1", "headquarters", "p1")]);
    const handler = new LoseHeadquartersActionHandlerImpl(services.objectService, services.definitionService);

    expect(handler.plan(loseHeadquarters("p1"))).toBeUndefined();
  });
});
