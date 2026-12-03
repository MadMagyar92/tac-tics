import { AppScope, type GameObject, type MapObject, type UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../__test__/config";
import { AWObjectServiceImpl } from "../../object/service";
import { ACTION_ROUTES } from "../routes";

const routeOf = (name: string) => ACTION_ROUTES.find((route) => route.name === name)!;

/** The objects of the repo's config, whose tank unit-1 of game-1 is at (3, 2), and has no outpost under it. */
const objects = () => new AWObjectServiceImpl(realAppConfig);
const game = (): GameObject => objects().load<GameObject>(AppScope.Game, { id: "game-1" })!;
const tank = (): UnitObject => objects().load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;

describe("ACTION_ROUTES", () => {
  it.each([
    ["new-map", undefined, ["mapName"]],
    ["new-game", "map", ["gameName"]],
    ["end-turn", "game", []],
    ["resign", "game", []],
    ["deploy", "outpost", ["unitName"]],
    ["attack", "unit", ["targetId"]],
    ["capture", "unit", []],
    ["move", "unit", ["terrainId"]],
    ["transport", "unit", ["targetId", "terrainId"]],
    ["supply", "unit", []],
  ])("links the %s action, by its name, to the objects of the scope %s, with the keys of its arguments, in order", (name, scope, keys) => {
    const route = routeOf(name);
    expect(route.name).toBe(name);
    expect(route.scope).toBe(scope);
    expect(route.arguments.map(({ key }) => key)).toEqual(keys);
  });

  it("has new maps as the only server action: a new game is made on its map", () => {
    expect(ACTION_ROUTES.filter(({ scope }) => scope === undefined).map(({ name }) => name)).toEqual(["new-map"]);
  });

  it("has no route for loading: a unit is loaded by moving onto its transporter", () => {
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("load");
  });

  it("has no route for adding funds, repairing all units or supplying all units: the end of the turn before them, or a resignation, is followed by them, and no other action by anything", () => {
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("add-funds");
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("repair-all");
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("supply-all");
    expect(ACTION_ROUTES.filter(({ chain }) => chain).map(({ name }) => name)).toEqual(["end-turn", "resign"]);
  });

  it("lists the targets of an attack, the terrain of a move, and the units and terrain of a transport, but nothing to create or deploy", () => {
    const listable = ACTION_ROUTES.flatMap(({ name, arguments: args }) => args.flatMap(({ resolveAll }, index) => (resolveAll ? [`${name} ${index}`] : [])));
    expect(listable).toEqual(["attack 0", "move 0", "transport 0", "transport 1"]);
  });

  it("takes many terrain for a move, to move through each in turn, and many of nothing else", () => {
    expect(ACTION_ROUTES.flatMap(({ name, arguments: args }) => args.filter(({ many }) => many).map(() => name))).toEqual(["move"]);
  });

  describe("the arguments", () => {
    it("resolve an id of a unit of the game, and of a terrain of its map or an outpost of the game, and a name to the definition of what to create or deploy", () => {
      const [target] = routeOf("attack").arguments;
      const [terrain] = routeOf("move").arguments;
      const input = { game: game(), unit: tank() };
      expect(target.resolve(objects(), input, "unit-1")).toEqual(tank());
      expect(terrain.resolve(objects(), input, "terrain-018")).toMatchObject({ identifier: { id: "terrain-018", mapId: "map-1" } });
      expect(terrain.resolve(objects(), input, "outpost-076")).toMatchObject({ identifier: { id: "outpost-076", gameId: "game-1" } });
      expect(terrain.resolve(objects(), input, "nope")).toBeUndefined();
      expect(routeOf("new-map").arguments[0].resolve(objects(), {}, "spann-island")).toEqual({ scope: "map", name: "spann-island" });
      expect(routeOf("new-game").arguments[0].resolve(objects(), {}, "2-player")).toEqual({ scope: "game", name: "2-player" });
      expect(routeOf("deploy").arguments[0].resolve(objects(), {}, "infantry")).toEqual({ scope: "unit", name: "infantry" });
    });

    it("give every square of the game as the terrain to list, and every other unit as the targets of an attack", () => {
      expect(routeOf("move").arguments[0].resolveAll!(objects(), { game: game(), unit: tank() })).toHaveLength(150);
      expect(routeOf("attack").arguments[0].resolveAll!(objects(), { game: game(), unit: tank() })).toEqual([]);
    });

    it("give the units the transport of the transporter holds as the targets of a transport, and none for a unit that holds no transport", () => {
      expect(routeOf("transport").arguments[0].resolveAll!(objects(), { game: game(), unit: tank() })).toEqual([]);
    });
  });

  describe("the inputs", () => {
    it("build each action on the input of its route, its name and the objects of its path, with the values of its arguments, by their keys", () => {
      const objectsOfUnit = { game: game(), unit: tank() };
      const spannIsland = { scope: "map", name: "spann-island" };
      expect(routeOf("new-map").buildInput(objects(), "new-map", {}, [{ key: "mapName", value: spannIsland }])).toEqual({ name: "new-map", target: spannIsland });
      const map = objects().load<MapObject>(AppScope.Map, { id: "map-1" })!;
      const twoPlayer = { scope: "game", name: "2-player" };
      expect(routeOf("new-game").buildInput(objects(), "new-game", { map }, [{ key: "gameName", value: twoPlayer }])).toEqual({ name: "new-game", map, target: twoPlayer });
      expect(routeOf("end-turn").buildInput(objects(), "end-turn", { game: game() }, [])).toEqual({ name: "end-turn", game: game() });
      expect(routeOf("attack").buildInput(objects(), "attack", objectsOfUnit, [{ key: "targetId", value: tank() }])).toMatchObject({ unit: tank(), target: tank() });
      const [terrain] = routeOf("move").arguments;
      const terrains = ["terrain-018", "outpost-076"].map((id) => terrain.resolve(objects(), objectsOfUnit, id));
      expect(routeOf("move").buildInput(objects(), "move", objectsOfUnit, [{ key: "terrainId", value: terrains }])).toMatchObject({ targets: terrains, unit: tank() });
      const transportValues = [{ key: "targetId", value: tank() }, { key: "terrainId", value: terrains[0] }];
      expect(routeOf("transport").buildInput(objects(), "transport", objectsOfUnit, transportValues)).toMatchObject({ unit: tank(), target: tank(), terrain: terrains[0] });
      expect(routeOf("supply").buildInput(objects(), "supply", objectsOfUnit, [])).toEqual({ name: "supply", ...objectsOfUnit });
    });

    it("build the funds, then the repair of all units, then the supply of all units, that follow the end of a turn, each by its own name, on the game as it is saved, not as the result holds it", () => {
      const { chain } = routeOf("end-turn");
      const result = { name: "end-turn", game: { ...game(), playerTurn: 1 }, units: [] };
      expect(chain!.map(({ buildInput }) => buildInput(objects(), result))).toEqual([
        { name: "add-funds", game: game() },
        { name: "repair-all", game: game() },
        { name: "supply-all", game: game() },
      ]);
    });

    it("build the end of the turn, then the funds, then the repair of all units, then the supply of all units, that follow a resignation, each on the game as it is saved", () => {
      const { chain } = routeOf("resign");
      const result = { name: "resign", game: { ...game(), turn: 9 }, player: {}, units: [], outposts: [] };
      expect(chain!.map(({ buildInput }) => buildInput(objects(), result))).toEqual([
        { name: "end-turn", game: game() },
        { name: "add-funds", game: game() },
        { name: "repair-all", game: game() },
        { name: "supply-all", game: game() },
      ]);
    });

    it("build nothing to follow the end of a turn or a resignation on a game that is not saved", () => {
      const missing = { ...game(), identifier: { id: "nope" } };
      const ended = { name: "end-turn", game: missing, units: [] };
      const resigned = { name: "resign", game: missing, player: {}, units: [], outposts: [] };
      expect(routeOf("end-turn").chain!.map(({ buildInput }) => buildInput(objects(), ended))).toEqual([undefined, undefined, undefined]);
      expect(routeOf("resign").chain!.map(({ buildInput }) => buildInput(objects(), resigned))).toEqual([undefined, undefined, undefined, undefined]);
    });

    it("build a capture on the outpost under the unit, and none for a unit on static terrain", () => {
      const on = { ...tank(), position: { x: 9, y: 2 } }; // outpost-039
      expect(routeOf("capture").buildInput(objects(), "capture", { game: game(), unit: on }, [])).toMatchObject({ target: { identifier: { id: "outpost-039" } } });
      expect(routeOf("capture").buildInput(objects(), "capture", { game: game(), unit: tank() }, [])).toBeUndefined();
    });
  });
});
