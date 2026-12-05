import { AppScope, type GameObject, type MapObject, type MoveActionInput, type MoveActionResult, type UnitObject } from "@tac-tics/api-aw";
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
    ["attack", "unit", ["targetId", "pathId"]],
    ["capture", "unit", ["pathId"]],
    ["join", "unit", ["pathId"]],
    ["load", "unit", ["pathId"]],
    ["transport", "unit", ["targetId", "terrainId", "pathId"]],
    ["supply", "unit", ["pathId"]],
    ["wait", "unit", ["pathId"]],
  ])("links the %s action, by its name, to the objects of the scope %s, with the keys of its arguments, in order", (name, scope, keys) => {
    const route = routeOf(name);
    expect(route.name).toBe(name);
    expect(route.scope).toBe(scope);
    expect(route.arguments.map(({ key }) => key)).toEqual(keys);
  });

  it("has new maps as the only server action: a new game is made on its map", () => {
    expect(ACTION_ROUTES.filter(({ scope }) => scope === undefined).map(({ name }) => name)).toEqual(["new-map"]);
  });

  it("has no route for moving: each action of a unit moves it along its path first", () => {
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("move");
  });

  it("has no route for adding funds, repairing all units or supplying all units: the end of the turn before them, or a resignation, is followed by them, and no other action by anything", () => {
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("add-funds");
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("repair-all");
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("supply-all");
    expect(ACTION_ROUTES.filter(({ chain }) => chain).map(({ name }) => name)).toEqual(["end-turn", "resign"]);
  });

  it("lists the targets of an attack, and the units and terrain of a transport, but no path, and nothing to create or deploy", () => {
    const listable = ACTION_ROUTES.flatMap(({ name, arguments: args }) => args.flatMap(({ resolveAll }, index) => (resolveAll ? [`${name} ${index}`] : [])));
    expect(listable).toEqual(["attack 0", "transport 0", "transport 1"]);
  });

  it("ends each action of a unit with its path, of many terrain, to move through each in turn, which is optional, and has nothing else many or optional", () => {
    const last = ACTION_ROUTES.filter(({ scope }) => scope === "unit").map(({ name, arguments: args }) => [name, args.at(-1)?.key]);
    expect(last).toEqual(["attack", "capture", "join", "load", "transport", "supply", "wait"].map((name) => [name, "pathId"]));
    expect(ACTION_ROUTES.flatMap(({ name, arguments: args }) => args.filter(({ many }) => many).map(() => name))).toEqual(["attack", "capture", "join", "load", "transport", "supply", "wait"]);
    expect(ACTION_ROUTES.flatMap(({ name, arguments: args }) => args.filter(({ optional }) => optional).map(() => name))).toEqual(["attack", "capture", "join", "load", "transport", "supply", "wait"]);
  });

  describe("the arguments", () => {
    it("resolve an id of a unit of the game, and of a terrain of its map or an outpost of the game, and a name to the definition of what to create or deploy", () => {
      const [target, terrain] = routeOf("attack").arguments;
      const input = { game: game(), unit: tank() };
      expect(target.resolve(objects(), input, "unit-1")).toEqual(tank());
      expect(terrain.resolve(objects(), input, "terrain-018")).toMatchObject({ identifier: { id: "terrain-018", mapId: "map-1" } });
      expect(terrain.resolve(objects(), input, "outpost-076")).toMatchObject({ identifier: { id: "outpost-076", gameId: "game-1" } });
      expect(terrain.resolve(objects(), input, "nope")).toBeUndefined();
      expect(routeOf("new-map").arguments[0].resolve(objects(), {}, "spann-island")).toEqual({ scope: "map", name: "spann-island" });
      expect(routeOf("new-game").arguments[0].resolve(objects(), {}, "2-player")).toEqual({ scope: "game", name: "2-player" });
      expect(routeOf("deploy").arguments[0].resolve(objects(), {}, "infantry")).toEqual({ scope: "unit", name: "infantry" });
    });

    it("give every square of the game as the terrain of a transport to list, and every other unit as the targets of an attack", () => {
      expect(routeOf("transport").arguments[1].resolveAll!(objects(), { game: game(), unit: tank() })).toHaveLength(150);
      expect(routeOf("attack").arguments[0].resolveAll!(objects(), { game: game(), unit: tank() })).toEqual([]);
    });

    it("give the units the transport of the transporter holds as the targets of a transport, and none for a unit that holds no transport", () => {
      expect(routeOf("transport").arguments[0].resolveAll!(objects(), { game: game(), unit: tank() })).toEqual([]);
    });
  });

  describe("the inputs", () => {
    it("build each action on the input of its route, its name and the values of its arguments, by their keys, but the path, which is the move's", () => {
      const objectsOfUnit = { game: game(), unit: tank() };
      const spannIsland = { scope: "map", name: "spann-island" };
      expect(routeOf("new-map").buildInput(objects(), "new-map", {}, [{ key: "mapName", value: spannIsland }])).toEqual({ name: "new-map", target: spannIsland });
      const map = objects().load<MapObject>(AppScope.Map, { id: "map-1" })!;
      const twoPlayer = { scope: "game", name: "2-player" };
      expect(routeOf("new-game").buildInput(objects(), "new-game", { map }, [{ key: "gameName", value: twoPlayer }])).toEqual({ name: "new-game", map, target: twoPlayer });
      expect(routeOf("end-turn").buildInput(objects(), "end-turn", { game: game() }, [])).toEqual({ name: "end-turn", game: game() });
      const [, terrain] = routeOf("attack").arguments;
      const terrains = ["terrain-018", "outpost-076"].map((id) => terrain.resolve(objects(), objectsOfUnit, id));
      const path = { key: "pathId", value: terrains };
      expect(routeOf("attack").buildInput(objects(), "attack", objectsOfUnit, [{ key: "targetId", value: tank() }, path])).toEqual({ name: "attack", ...objectsOfUnit, target: tank() });
      const transportValues = [{ key: "targetId", value: tank() }, { key: "terrainId", value: terrains[0] }, path];
      expect(routeOf("transport").buildInput(objects(), "transport", objectsOfUnit, transportValues)).toEqual({ name: "transport", ...objectsOfUnit, target: tank(), terrain: terrains[0] });
      expect(routeOf("supply").buildInput(objects(), "supply", objectsOfUnit, [path])).toEqual({ name: "supply", ...objectsOfUnit });
      expect(routeOf("wait").buildInput(objects(), "wait", objectsOfUnit, [path])).toEqual({ name: "wait", ...objectsOfUnit });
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

    it("build a capture on the outpost under the unit, wherever the move leaves it, and none for a unit on static terrain, whatever its path", () => {
      const input = { game: game(), unit: tank() };
      const [terrain] = routeOf("capture").arguments;
      const path = [{ key: "pathId", value: ["terrain-018", "outpost-039"].map((id) => terrain.resolve(objects(), input, id)) }];
      const on = { ...tank(), position: { x: 9, y: 2 } }; // outpost-039
      expect(routeOf("capture").buildInput(objects(), "capture", { game: game(), unit: on }, [{ key: "pathId", value: [] }])).toMatchObject({ target: { identifier: { id: "outpost-039" } } });
      expect(routeOf("capture").buildInput(objects(), "capture", input, path)).toBeUndefined();
    });

    it("build a load into the unit saved on the square the move leaves the unit on, and none on a square no other unit is saved on, whatever its path", () => {
      const rider = { ...tank(), identifier: { id: "rider", gameId: "game-1" } }; // moved onto the tank's square at (3, 2)
      const path = [{ key: "pathId", value: [] }];
      expect(routeOf("load").buildInput(objects(), "load", { game: game(), unit: rider }, path)).toEqual({ name: "load", game: game(), unit: rider, target: tank() });
      expect(routeOf("load").buildInput(objects(), "load", { game: game(), unit: tank() }, path)).toBeUndefined();
      expect(routeOf("load").buildInput(objects(), "load", { game: game(), unit: { ...rider, position: { x: 4, y: 2 } } }, path)).toBeUndefined();
    });

    it("build a join into the unit saved on the square the move leaves the unit on, with the move the move leaves, and none without that move or that unit", () => {
      const joiner = { ...tank(), identifier: { id: "joiner", gameId: "game-1" } }; // moved onto the tank's square at (3, 2)
      const move = { identifier: { id: "move-1", gameId: "game-1", unitId: "joiner" }, definition: { scope: "move", name: "tread" }, fuel: 59 };
      const path = [{ key: "pathId", value: [] }];
      expect(routeOf("join").buildInput(objects(), "join", { game: game(), unit: joiner, move }, path)).toEqual({ name: "join", game: game(), unit: joiner, move, target: tank() });
      expect(routeOf("join").buildInput(objects(), "join", { game: game(), unit: joiner }, path)).toBeUndefined();
      expect(routeOf("join").buildInput(objects(), "join", { game: game(), unit: { ...joiner, position: { x: 4, y: 2 } }, move }, path)).toBeUndefined();
    });
  });

  describe("the moves", () => {
    const moveOf = (name: string) => routeOf(name).move!;
    const input = () => ({ game: game(), unit: tank() });
    /** The value of the path through the terrain `ids`, in order. */
    const pathOf = (...ids: string[]) => ({ key: "pathId", value: ids.map((id) => routeOf("wait").arguments[0].resolve(objects(), input(), id)) });
    /** The result of a move that leaves the tank at (4, 2). */
    const resultOf = (): MoveActionResult => ({
      name: "move",
      unit: { ...tank(), position: { x: 4, y: 2 }, moved: true },
      move: { identifier: { id: "move-1", gameId: "game-1", unitId: "unit-1" }, definition: { scope: "move", name: "tread" }, fuel: 59 },
      interrupted: false,
      capture: undefined,
    });

    it("come before each action of a unit, and no other", () => {
      expect(ACTION_ROUTES.filter(({ move }) => move).map(({ name }) => name)).toEqual(["attack", "capture", "join", "load", "transport", "supply", "wait"]);
    });

    it("are built on the unit and the terrain of its path, in order, as the targets of the move", () => {
      const path = pathOf("terrain-034", "terrain-049");
      expect(moveOf("attack").buildInput(objects(), input(), [{ key: "targetId", value: tank() }, path])).toEqual({ name: "move", ...input(), targets: path.value, canEndOnAlly: false });
      expect(moveOf("wait").buildInput(objects(), input(), [path])).toEqual({ name: "move", ...input(), targets: path.value, canEndOnAlly: false });
    });

    it("let the moves of a join and a load alone end on an ally", () => {
      const path = pathOf("terrain-034");
      const target = { key: "targetId", value: tank() };
      expect((moveOf("join").buildInput(objects(), input(), [path]) as MoveActionInput).canEndOnAlly).toBe(true);
      expect((moveOf("load").buildInput(objects(), input(), [path]) as MoveActionInput).canEndOnAlly).toBe(true);
      expect((moveOf("attack").buildInput(objects(), input(), [target, path]) as MoveActionInput).canEndOnAlly).toBe(false);
      expect((moveOf("transport").buildInput(objects(), input(), [target, { key: "terrainId", value: undefined }, path]) as MoveActionInput).canEndOnAlly).toBe(false);
      expect((moveOf("wait").buildInput(objects(), input(), [path]) as MoveActionInput).canEndOnAlly).toBe(false);
    });

    it("are skipped for a path left empty, so the unit acts where it stands", () => {
      expect(moveOf("wait").buildInput(objects(), input(), [pathOf()])).toBeUndefined();
    });

    it("give each action the unit as the move leaves it, and a join the unit's move as well", () => {
      for (const name of ["attack", "capture", "load", "transport", "supply", "wait"]) {
        expect(moveOf(name).buildObjectInput(input(), resultOf()), name).toEqual({ ...input(), unit: resultOf().unit });
      }
      expect(moveOf("join").buildObjectInput(input(), resultOf())).toEqual({ ...input(), unit: resultOf().unit, move: resultOf().move });
    });

    it("give a join or a load nothing after an interrupted move, which may stop on another ally, and every other action the unit where the move stops", () => {
      const interrupted = { ...resultOf(), interrupted: true };
      expect(moveOf("join").buildObjectInput(input(), interrupted)).toBeUndefined();
      expect(moveOf("load").buildObjectInput(input(), interrupted)).toBeUndefined();
      for (const name of ["attack", "capture", "transport", "supply", "wait"]) {
        expect(moveOf(name).buildObjectInput(input(), interrupted), name).toEqual({ ...input(), unit: resultOf().unit });
      }
    });
  });
});
