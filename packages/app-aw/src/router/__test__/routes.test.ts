import { AppScope, type GameObject, type MapObject, type MoveActionInput, type MoveActionResult, type UnitObject } from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../__test__/config";
import { AWObjectServiceImpl } from "../../object/service";
import { ACTION_ROUTES, PASSIVE_ROUTES } from "../routes";

const routeOf = (name: string) => ACTION_ROUTES.find((route) => route.name === name)!;

/** The objects of the repo's config, whose tank unit-1 of game-1 is at (3, 2), and has no outpost under it. */
const objects = () => new AWObjectServiceImpl(realAppConfig);
const game = (): GameObject => objects().load<GameObject>(AppScope.Game, { id: "game-1" })!;
const tank = (): UnitObject => objects().load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;

describe("ACTION_ROUTES", () => {
  it.each([
    ["new-map", undefined, ["mapName"]],
    ["shutdown", undefined, []],
    ["new-game", "map", ["gameName"]],
    ["end-turn", "game", []],
    ["resign", "game", []],
    ["deploy", "outpost", ["unitName"]],
    ["attack", "unit", ["targetId", "pathId"]],
    ["capture", "unit", ["pathId"]],
    ["transport", "unit", ["targetId", "terrainId", "pathId"]],
    ["supply", "unit", ["pathId"]],
    ["stealth", "unit", ["pathId"]],
    ["move", "unit", ["pathId"]],
  ])("links the %s action, by its name, to the objects of the scope %s, with the keys of its arguments, in order", (name, scope, keys) => {
    const route = routeOf(name);
    expect(route.name).toBe(name);
    expect(route.scope).toBe(scope);
    expect(route.arguments.map(({ key }) => key)).toEqual(keys);
  });

  it("has new maps and the shutdown as the only server actions: a new game is made on its map", () => {
    expect(ACTION_ROUTES.filter(({ scope }) => scope === undefined).map(({ name }) => name)).toEqual(["new-map", "shutdown"]);
  });

  it("builds the shutdown by its name alone", () => {
    expect(routeOf("shutdown").getInput(objects(), "shutdown", {}, [])).toEqual({ name: "shutdown" });
  });

  it("has no route for waiting, joining or loading: moving carries out each, as the square its path ends on implies", () => {
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("wait");
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("join");
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("load");
  });

  it("has no route for adding funds, repairing all units or supplying all units: they are passive actions, which follow the end of a turn", () => {
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("add-funds");
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("repair-all");
    expect(ACTION_ROUTES.map(({ name }) => name)).not.toContain("supply-all");
  });

  it("lists the targets of an attack, and the units and terrain of a transport, but no path, and nothing to create or deploy", () => {
    const listable = ACTION_ROUTES.flatMap(({ name, arguments: args }) => args.flatMap(({ resolveAll }, index) => (resolveAll ? [`${name} ${index}`] : [])));
    expect(listable).toEqual(["attack 0", "transport 0", "transport 1"]);
  });

  it("ends each action of a unit with its path, of many terrain, to move through each in turn, which is optional, and has nothing else many or optional", () => {
    const last = ACTION_ROUTES.filter(({ scope }) => scope === "unit").map(({ name, arguments: args }) => [name, args.at(-1)?.key]);
    expect(last).toEqual(["attack", "capture", "transport", "supply", "stealth", "move"].map((name) => [name, "pathId"]));
    expect(ACTION_ROUTES.flatMap(({ name, arguments: args }) => args.filter(({ many }) => many).map(() => name))).toEqual(["attack", "capture", "transport", "supply", "stealth", "move"]);
    expect(ACTION_ROUTES.flatMap(({ name, arguments: args }) => args.filter(({ optional }) => optional).map(() => name))).toEqual(["attack", "capture", "transport", "supply", "stealth", "move"]);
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

    it("find and list as the targets of an attack only the units the player can see: a unit in stealth only when it is next to one of theirs", () => {
      const service = objects();
      const sub = (id: string, x: number): UnitObject => ({ ...tank(), identifier: { id, gameId: "game-1" }, definition: { scope: "unit", name: "sub" }, playerId: "player-2", position: { x, y: 2 }, stealthId: "stealth-1" });
      service.save<UnitObject>(AppScope.Unit, sub("near", 4)); // next to the tank at (3, 2)
      service.save<UnitObject>(AppScope.Unit, sub("far", 6));
      const [target] = routeOf("attack").arguments;
      const input = { game: game(), unit: tank() };

      expect(target.resolve(service, input, "near")).toMatchObject({ identifier: { id: "near" } });
      expect(target.resolve(service, input, "far")).toBeUndefined();
      expect(target.resolveAll!(service, input).map(({ identifier }: UnitObject) => identifier.id)).toEqual(["near"]);
    });

    it("give the units the transport of the transporter holds as the targets of a transport, and none for a unit that holds no transport", () => {
      expect(routeOf("transport").arguments[0].resolveAll!(objects(), { game: game(), unit: tank() })).toEqual([]);
    });
  });

  describe("the inputs", () => {
    it("build each action on the input of its route, its name and the values of its arguments, by their keys, but the path, which is the move's", () => {
      const objectsOfUnit = { game: game(), unit: tank() };
      const spannIsland = { scope: "map", name: "spann-island" };
      expect(routeOf("new-map").getInput(objects(), "new-map", {}, [{ key: "mapName", value: spannIsland }])).toEqual({ name: "new-map", target: spannIsland });
      const map = objects().load<MapObject>(AppScope.Map, { id: "map-1" })!;
      const twoPlayer = { scope: "game", name: "2-player" };
      expect(routeOf("new-game").getInput(objects(), "new-game", { map }, [{ key: "gameName", value: twoPlayer }])).toEqual({ name: "new-game", map, target: twoPlayer });
      expect(routeOf("end-turn").getInput(objects(), "end-turn", { game: game() }, [])).toEqual({ name: "end-turn", game: game() });
      const [, terrain] = routeOf("attack").arguments;
      const terrains = ["terrain-018", "outpost-076"].map((id) => terrain.resolve(objects(), objectsOfUnit, id));
      const path = { key: "pathId", value: terrains };
      expect(routeOf("attack").getInput(objects(), "attack", objectsOfUnit, [{ key: "targetId", value: tank() }, path])).toEqual({ name: "attack", ...objectsOfUnit, target: tank() });
      const transportValues = [{ key: "targetId", value: tank() }, { key: "terrainId", value: terrains[0] }, path];
      expect(routeOf("transport").getInput(objects(), "transport", objectsOfUnit, transportValues)).toEqual({ name: "transport", ...objectsOfUnit, target: tank(), terrain: terrains[0] });
      expect(routeOf("supply").getInput(objects(), "supply", objectsOfUnit, [path])).toEqual({ name: "supply", ...objectsOfUnit });
    });

    it("build a wait in place of the action of a unit whose move was interrupted, where the move stops, and nothing when it stops on another unit's square", () => {
      const away = { ...tank(), position: { x: 4, y: 2 } };
      const onTank = { ...tank(), identifier: { id: "other", gameId: "game-1" } }; // stopped on the tank's square at (3, 2)
      const path = { key: "pathId", value: [] };
      for (const name of ["capture", "supply", "stealth", "move"]) {
        expect(routeOf(name).getInput(objects(), name, { game: game(), unit: away, interrupted: true }, [path]), name).toEqual({ name: "wait", game: game(), unit: away });
        expect(routeOf(name).getInput(objects(), name, { game: game(), unit: onTank, interrupted: true }, [path]), name).toBeUndefined();
      }
      expect(routeOf("attack").getInput(objects(), "attack", { game: game(), unit: away, interrupted: true }, [{ key: "targetId", value: tank() }, path])).toEqual({ name: "wait", game: game(), unit: away });
    });

    it("build a capture on the outpost under the unit, wherever the move leaves it, and none for a unit on static terrain, whatever its path", () => {
      const input = { game: game(), unit: tank() };
      const [terrain] = routeOf("capture").arguments;
      const path = [{ key: "pathId", value: ["terrain-018", "outpost-039"].map((id) => terrain.resolve(objects(), input, id)) }];
      const on = { ...tank(), position: { x: 9, y: 2 } }; // outpost-039
      expect(routeOf("capture").getInput(objects(), "capture", { game: game(), unit: on }, [{ key: "pathId", value: [] }])).toMatchObject({ target: { identifier: { id: "outpost-039" } } });
      expect(routeOf("capture").getInput(objects(), "capture", input, path)).toBeUndefined();
    });

    it("build moving into the action the square the move leaves the unit on implies: a wait where no other unit is saved, a join into the unit of its kind saved there, with the move the move leaves, and a load into any other", () => {
      const joiner = { ...tank(), identifier: { id: "joiner", gameId: "game-1" } }; // moved onto the tank's square at (3, 2)
      const rider = { ...joiner, definition: { scope: "unit", name: "infantry" } };
      const away = { ...joiner, position: { x: 4, y: 2 } };
      const move = { identifier: { id: "move-1", gameId: "game-1", unitId: "joiner" }, definition: { scope: "move", name: "tread" }, fuel: 59 };
      const path = [{ key: "pathId", value: [] }];
      expect(routeOf("move").getInput(objects(), "move", { game: game(), unit: tank(), move }, path)).toEqual({ name: "wait", game: game(), unit: tank() });
      expect(routeOf("move").getInput(objects(), "move", { game: game(), unit: away, move }, path)).toEqual({ name: "wait", game: game(), unit: away });
      expect(routeOf("move").getInput(objects(), "move", { game: game(), unit: joiner, move }, path)).toEqual({ name: "join", game: game(), unit: joiner, move, target: tank() });
      expect(routeOf("move").getInput(objects(), "move", { game: game(), unit: joiner }, path)).toBeUndefined();
      expect(routeOf("move").getInput(objects(), "move", { game: game(), unit: rider, move }, path)).toEqual({ name: "load", game: game(), unit: rider, target: tank() });
    });
  });

  describe("the moves", () => {
    const moveOf = (name: string) => routeOf(name).move!;
    const input = () => ({ game: game(), unit: tank() });
    /** The value of the path through the terrain `ids`, in order. */
    const pathOf = (...ids: string[]) => ({ key: "pathId", value: ids.map((id) => routeOf("move").arguments[0].resolve(objects(), input(), id)) });
    /** The result of a move that leaves the tank at (4, 2). */
    const resultOf = (): MoveActionResult => ({
      name: "move",
      unit: { ...tank(), position: { x: 4, y: 2 }, moved: true },
      move: { identifier: { id: "move-1", gameId: "game-1", unitId: "unit-1" }, definition: { scope: "move", name: "tread" }, fuel: 59 },
      interrupted: false,
      capture: undefined,
    });

    it("come before each action of a unit, and no other", () => {
      expect(ACTION_ROUTES.filter(({ move }) => move).map(({ name }) => name)).toEqual(["attack", "capture", "transport", "supply", "stealth", "move"]);
    });

    it("are built on the unit and the terrain of its path, in order, as the targets of the move", () => {
      const path = pathOf("terrain-034", "terrain-049");
      expect(moveOf("attack").getInput(objects(), input(), [{ key: "targetId", value: tank() }, path])).toEqual({ name: "move", ...input(), targets: path.value, canEndOnAlly: false });
      expect(moveOf("move").getInput(objects(), input(), [path])).toEqual({ name: "move", ...input(), targets: path.value, canEndOnAlly: true });
    });

    it("let the move of moving alone end on an ally, which it joins or loads into", () => {
      const path = pathOf("terrain-034");
      const target = { key: "targetId", value: tank() };
      expect((moveOf("move").getInput(objects(), input(), [path]) as MoveActionInput).canEndOnAlly).toBe(true);
      expect((moveOf("attack").getInput(objects(), input(), [target, path]) as MoveActionInput).canEndOnAlly).toBe(false);
      expect((moveOf("transport").getInput(objects(), input(), [target, { key: "terrainId", value: undefined }, path]) as MoveActionInput).canEndOnAlly).toBe(false);
      expect((moveOf("supply").getInput(objects(), input(), [path]) as MoveActionInput).canEndOnAlly).toBe(false);
    });

    it("are skipped for a path left empty, so the unit acts where it stands", () => {
      expect(moveOf("move").getInput(objects(), input(), [pathOf()])).toBeUndefined();
    });

    it("give each action the unit as the move leaves it, and moving the unit's move as well, for a join", () => {
      for (const name of ["attack", "capture", "transport", "supply", "stealth"]) {
        expect(moveOf(name).getObjectInput(input(), resultOf()), name).toEqual({ ...input(), unit: resultOf().unit });
      }
      expect(moveOf("move").getObjectInput(input(), resultOf())).toEqual({ ...input(), unit: resultOf().unit, move: resultOf().move });
    });

    it("give each action the unit where an interrupted move stops, and that the move was interrupted, so the action waits there instead", () => {
      const interrupted = { ...resultOf(), interrupted: true };
      for (const name of ["attack", "capture", "transport", "supply", "stealth"]) {
        expect(moveOf(name).getObjectInput(input(), interrupted), name).toEqual({ ...input(), unit: resultOf().unit, interrupted: true });
      }
      expect(moveOf("move").getObjectInput(input(), interrupted)).toEqual({ ...input(), unit: resultOf().unit, interrupted: true, move: resultOf().move });
    });
  });
});

describe("PASSIVE_ROUTES", () => {
  /** The routes that start a turn, the end of the game that can come first, and the end of the turn that follows a resignation, which all build on the game as it is saved. */
  const turnRoutes = () => PASSIVE_ROUTES.filter(({ name, follows }) => name !== "save-all" && (follows.includes("resign") || follows.includes("end-turn")));
  const routeOfPassive = (name: string, follows: string) => PASSIVE_ROUTES.find((route) => route.name === name && route.follows.includes(follows))!;
  const player = (id: string, order: number) => ({ identifier: { id, gameId: "game-1" }, definition: { scope: "player", name: "orange-star" }, order, funds: 0, defeated: true });

  it("follow a resignation with the end of the turn, the end of a turn with the end of the game, the start of a turn with the daily fuel, the funds, the repair and the supply of all units, each win condition the action that can meet it, and the end of a turn and a shutdown with the save of all objects, last", () => {
    expect(PASSIVE_ROUTES.map(({ name, follows }) => [name, follows])).toEqual([
      ["end-turn", ["resign"]],
      ["end-turn", ["lose-units"]],
      ["end-game", ["end-turn"]],
      ["spend-fuel", ["end-turn", "new-game"]],
      ["add-funds", ["end-turn", "new-game"]],
      ["repair-all", ["end-turn", "new-game"]],
      ["supply-all", ["end-turn", "new-game"]],
      ["lose-headquarters", ["capture"]],
      ["lose-units", ["attack"]],
      ["lose-fuel", ["spend-fuel"]],
      ["save-all", ["end-turn", "shutdown"]],
    ]);
  });

  it("build each action that starts a turn by its own name, on the game as it is saved, not as the result it follows holds it", () => {
    const result = { name: "end-turn", game: { ...game(), playerTurn: 1 }, units: [] };
    expect(turnRoutes().map(({ name, getInput }) => getInput(objects(), name, result))).toEqual([
      { name: "end-turn", game: game() },
      { name: "end-game", game: game() },
      { name: "spend-fuel", game: game() },
      { name: "add-funds", game: game() },
      { name: "repair-all", game: game() },
      { name: "supply-all", game: game() },
    ]);
  });

  it("build nothing that starts a turn on a game that is not saved", () => {
    const result = { name: "end-turn", game: { ...game(), identifier: { id: "nope" } }, units: [] };
    expect(turnRoutes().map(({ name, getInput }) => getInput(objects(), name, result))).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });

  it("build the save of all objects by its name alone, whatever it follows, even a game that is not saved", () => {
    const route = routeOfPassive("save-all", "end-turn");
    const ended = { name: "end-turn", game: game(), units: [] };
    const unsaved = { ...ended, game: { ...game(), identifier: { id: "nope" } } };

    expect(route.getInput(objects(), "save-all", ended)).toEqual({ name: "save-all" });
    expect(route.getInput(objects(), "save-all", unsaved)).toEqual({ name: "save-all" });
    expect(route.getInput(objects(), "save-all", { name: "shutdown" })).toEqual({ name: "save-all" });
  });

  it("build the end of the turn after a loss of units only when a defeated player had the turn, and the game goes on", () => {
    const route = routeOfPassive("end-turn", "lose-units");
    const defeat = (order: number) => ({ name: "lose-units", game: game(), players: [player("player-1", order)], outposts: [] });
    const over = objects();
    over.save<GameObject>(AppScope.Game, { ...game(), winId: "win-1" });

    expect(route.getInput(objects(), "end-turn", defeat(0))).toEqual({ name: "end-turn", game: game() });
    expect(route.getInput(objects(), "end-turn", defeat(1))).toBeUndefined();
    expect(route.getInput(over, "end-turn", defeat(0))).toBeUndefined();
  });

  it("build the loss of headquarters for the player of the capturing unit, once the capture is over", () => {
    const route = routeOfPassive("lose-headquarters", "capture");
    const target = { identifier: { id: "outpost-042", gameId: "game-1" }, definition: { scope: "outpost", name: "headquarters" }, position: { x: 12, y: 2 }, playerId: "player-1", deployId: undefined };
    const capture = (health: number) => ({ name: "capture", unit: tank(), target, capture: { identifier: { id: "capture-1", gameId: "game-1", unitId: "unit-1" }, definition: { scope: "capture", name: "infantry" }, health } });

    expect(route.getInput(objects(), "lose-headquarters", capture(0))).toEqual({ name: "lose-headquarters", game: game(), playerId: "player-1" });
    expect(route.getInput(objects(), "lose-headquarters", capture(10))).toBeUndefined();
  });

  it("build the loss of units on the players of the units an attack destroys, the attacker's or the target's, and nothing when it destroys none", () => {
    const route = routeOfPassive("lose-units", "attack");
    const enemy = { ...tank(), identifier: { id: "enemy", gameId: "game-1" }, playerId: "player-2" };
    const attack = (unitHealth: number, targetHealth: number) => ({ name: "attack", unit: { ...tank(), health: unitHealth }, target: { ...enemy, health: targetHealth }, attack: {}, counterAttack: undefined });

    expect(route.getInput(objects(), "lose-units", attack(100, 0))).toEqual({ name: "lose-units", game: game(), playerIds: ["player-2"] });
    expect(route.getInput(objects(), "lose-units", attack(-5, 40))).toEqual({ name: "lose-units", game: game(), playerIds: ["player-1"] });
    expect(route.getInput(objects(), "lose-units", attack(100, 40))).toBeUndefined();
  });

  it("build the loss of units to fuel on the players of the units the daily fuel destroys, and nothing when it destroys none", () => {
    const route = routeOfPassive("lose-fuel", "spend-fuel");
    const spent = (destroyed: UnitObject[]) => ({ name: "spend-fuel", moves: [], destroyed });

    expect(route.getInput(objects(), "lose-fuel", spent([tank()]))).toEqual({ name: "lose-fuel", game: game(), playerIds: ["player-1"] });
    expect(route.getInput(objects(), "lose-fuel", spent([]))).toBeUndefined();
  });
});
