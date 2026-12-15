import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  Id,
  ObjectService,
} from "@tac-tics/api";
import type {
  AttackDefinition,
  AttackObject,
  DeployActionInput,
  DeployDefinition,
  DeployObject,
  GameDefinition,
  GameObject,
  MoveObject,
  OutpostObject,
  PlayerObject,
  UnitDefinition,
  UnitObject,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { DEPLOY_ACTION, DeployActionHandlerImpl } from "../deploy";
import { executePlan } from "./execute";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

const attackDefinition = (name: string, ammoMax: number): AttackDefinition => ({
  definition: key("attack", name),
  ammoMax,
  rangeMin: 1,
  rangeMax: 1,
  damage: [],
});

const kind = (name: string, fundsCost: number, fuelMax: number, attacks: string[]): UnitDefinition => ({
  definition: key("unit", name),
  fundsCost,
  fuelMax,
  fuelDaily: 0,
  moveMax: 3,
  move: key("move", "foot"),
  ignoreDefense: false,
  attacks: attacks.map((attack) => key("attack", attack)),
  capture: undefined,
  transport: undefined,
  supply: undefined,
  stealth: undefined,
});

const gameDefinition = (name: string, unitsMax: number): GameDefinition => ({ definition: key("game", name), turnsMax: 100, playersMax: 2, unitsMax, teams: [] });

const deployDefinition = (name: string, units: string[]): DeployDefinition => ({
  definition: key("deploy", name),
  allowed: units.map((unit) => ({ unit: key("unit", unit) })),
});

const definitions: Definition[] = [
  attackDefinition("cannon", 9),
  attackDefinition("machine-gun", 99),
  attackDefinition("empty", 0),
  kind("tank", 7000, 60, ["cannon", "machine-gun"]),
  kind("infantry", 1000, 99, ["machine-gun"]),
  kind("recon", 4000, 80, []),
  kind("free", 0, 10, []),
  kind("artillery", 6000, 50, ["cannon", "missing"]), // an attack that is not defined
  kind("zero", 1000, 5, ["empty"]), // an attack with a capacity of zero
  { ...kind("apc", 5000, 70, []), transport: key("transport", "apc"), supply: key("supply", "apc") },
  gameDefinition("2-player", 50),
  gameDefinition("small", 2), // a game in which each player can have two units at most
  deployDefinition("factory", ["tank", "infantry", "recon", "free", "artillery", "zero", "apc"]),
  deployDefinition("airport", ["fighter"]),
];

type Loaded = { units: UnitObject[]; players: PlayerObject[]; deploys: DeployObject[] };

/**
 * A definition service that knows `definitions` and remembers what it was asked for, and an object service that holds
 * `units`, `players` and `deploys` and remembers every save, in order. A saved unit joins the units held, and a saved
 * player takes the place of the one held.
 */
function createWorld(units: UnitObject[] = [], players: PlayerObject[] = [player("p1", 0), player("p2", 1)], deploys: DeployObject[] = factories) {
  const known = new Map(definitions.map((definition) => [`${definition.definition.scope}:${definition.definition.name}`, definition]));
  const requested: DefinitionKey[] = [];
  const definitionService: DefinitionService = {
    get<D extends Definition>(requestedKey: DefinitionKey): D | undefined {
      requested.push(requestedKey);
      return known.get(`${requestedKey.scope}:${requestedKey.name}`) as D | undefined;
    },
    loadAll: () => {
      throw new Error("unexpected loadAll of definitions");
    },
  };

  const loaded: Loaded = { units: [...units], players: [...players], deploys: [...deploys] };
  const saves: { scope: string; object: unknown }[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      if (scope !== "unit" && scope !== "player") {
        unexpected(`loadAllFromGame in the scope "${scope}"`);
      }
      const objects: BaseObject<Id>[] = scope === "unit" ? loaded.units : loaded.players;
      return new Map(objects.filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope !== "deploy") {
        unexpected(`load in the scope "${scope}"`);
      }
      const { id, gameId, outpostId } = identifier as DeployObject["identifier"];
      return loaded.deploys.find(({ identifier: candidate }) => candidate.id === id && candidate.gameId === gameId && candidate.outpostId === outpostId) as unknown as O | undefined;
    },
    saveAll: () => unexpected("saveAll"),
    saveAllForGame: () => unexpected("saveAllForGame"),
    delete: () => unexpected("delete"),
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push({ scope, object });
      if (scope === "unit") {
        loaded.units.push(object as unknown as UnitObject);
      }
      if (scope === "player") {
        const kept = object as unknown as PlayerObject;
        loaded.players = loaded.players.map((candidate) => (sameReference(candidate, kept) ? kept : candidate));
      }
      return object.identifier;
    },
  };

  const saved = (scope: string) => saves.filter((save) => save.scope === scope).map((save) => save.object);
  return { handler: new DeployActionHandlerImpl(objectService, definitionService), requested, saves, saved, loaded };
}

const sameReference = (a: PlayerObject, b: PlayerObject): boolean => a.identifier.id === b.identifier.id && a.identifier.gameId === b.identifier.gameId;

const game = (playerTurn = 0, id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn, mapId: "m1", winId: undefined });

const player = (id = "p1", order = 0, funds = 10000, gameId = "g1"): PlayerObject => ({
  identifier: { id, gameId },
  definition: key("player", "orange-star"),
  order,
  funds,
  defeated: false,
});

/** The outpost at (x, y), controlled by `playerId`, or by nobody when it is null, with the deploy `deployId`, or none when it is null. */
const outpost = (x: number, y: number, playerId: string | null = "p1", gameId = "g1", deployId: string | null = "deploy-1"): OutpostObject => ({
  identifier: { id: `base-${x}-${y}`, gameId },
  definition: key("outpost", "factory"),
  position: { x, y },
  playerId: playerId ?? undefined,
  deployId: deployId ?? undefined,
});

/** The deploy of the outpost at (x, y), of the deploy definition `name`. */
const deployOf = (x: number, y: number, name = "factory"): DeployObject => ({
  identifier: { id: "deploy-1", gameId: "g1", outpostId: `base-${x}-${y}` },
  definition: key("deploy", name),
});

/** The factory deploys of the outposts the units are deployed from. */
const factories = [deployOf(3, 4), deployOf(1, 1), deployOf(2, 1)];

const existing = (id: string, x: number, y: number, gameId = "g1", playerId = "p2"): UnitObject => ({
  identifier: { id, gameId },
  definition: key("unit", "recon"),
  position: { x, y },
  moved: false,
  acted: false,
  health: 100,
  playerId,
  moveId: "move-1",
  attackIds: [],
  transportId: undefined,
  captureId: undefined,
  supplyId: undefined,
  stealthId: undefined,
});

type Options = { gameTurn?: number; gameId?: string; where?: OutpostObject; what?: DefinitionKey };

const deploy = ({ gameTurn = 0, gameId = "g1", where = outpost(3, 4), what = key("unit", "tank") }: Options = {}): DeployActionInput => ({
  name: DEPLOY_ACTION,
  game: game(gameTurn, gameId),
  outpost: where,
  target: what,
});

/** The deploy of a tank in a game of the definition "small". */
const inSmallGame = (): DeployActionInput => ({ ...deploy(), game: { ...game(), definition: key("game", "small") } });

/** The unit that `world` saves when it carries out `actionInput`. */
const deployed = (world: ReturnType<typeof createWorld>, actionInput: DeployActionInput): UnitObject => {
  executePlan(world.handler, world.handler.plan(actionInput)!);
  return world.saved("unit")[0] as UnitObject;
};

/** A world where p1 has the first turn, and both players have `funds`. */
const withFunds = (funds: number, units: UnitObject[] = []) => createWorld(units, [player("p1", 0, funds), player("p2", 1, funds)]);

describe("DEPLOY_ACTION", () => {
  it("is the action named deploy", () => {
    expect(DEPLOY_ACTION).toBe("deploy");
  });
});

describe("DeployActionHandlerImpl", () => {
  describe("plan", () => {
    it("is true for the player whose turn it is, on an outpost the player controls, with the funds, and no unit there", () => {
      expect(createWorld().handler.plan(deploy())).toBeDefined();
    });

    describe("the turn", () => {
      it("is false when it is the turn of another player than the one who controls the outpost", () => {
        expect(createWorld().handler.plan(deploy({ gameTurn: 1 }))).toBeUndefined();
      });

      it("is true for the player of the second turn, on their turn", () => {
        expect(createWorld().handler.plan(deploy({ gameTurn: 1, where: outpost(3, 4, "p2") }))).toBeDefined();
      });

      it("is false when no player has the turn", () => {
        expect(createWorld().handler.plan(deploy({ gameTurn: 5 }))).toBeUndefined();
      });

      it("is false when there are no players", () => {
        expect(createWorld([], []).handler.plan(deploy())).toBeUndefined();
      });

      it("is false when the player whose turn it is is in another game", () => {
        expect(createWorld([], [player("p1", 0, 10000, "g2")]).handler.plan(deploy())).toBeUndefined();
      });

      it("does not take the player of another game who has the same turn", () => {
        expect(createWorld([], [player("p9", 0, 0, "g2"), player("p1", 0, 10000)]).handler.plan(deploy())).toBeDefined();
      });
    });

    describe("the control of the outpost", () => {
      it("is false for an outpost another player controls", () => {
        expect(createWorld().handler.plan(deploy({ where: outpost(3, 4, "p2") }))).toBeUndefined();
      });

      it("is false for an outpost nobody controls", () => {
        expect(createWorld().handler.plan(deploy({ where: outpost(3, 4, null) }))).toBeUndefined();
      });
    });

    describe("the funds", () => {
      it.each([[7000, true], [7001, true], [10000, true], [6999, false], [0, false]])("with %i funds, a tank that costs 7000 is %s", (funds, allowed) => {
        expect(withFunds(funds).handler.plan(deploy()) !== undefined).toBe(allowed);
      });

      it("is true for a unit that costs nothing, with no funds", () => {
        expect(withFunds(0).handler.plan(deploy({ what: key("unit", "free") }))).toBeDefined();
      });
    });

    describe("the deploy of the outpost", () => {
      it("is false for an outpost that deploys no units", () => {
        expect(createWorld().handler.plan(deploy({ where: outpost(3, 4, "p1", "g1", null) }))).toBeUndefined();
      });

      it("is false for a unit the deploy definition of the outpost does not allow", () => {
        expect(createWorld([], undefined, [deployOf(3, 4, "airport")]).handler.plan(deploy())).toBeUndefined();
      });

      it("is false when the deploy of the outpost is not held", () => {
        expect(createWorld([], undefined, []).handler.plan(deploy())).toBeUndefined();
      });

      it("is false when the deploy definition of the outpost is not defined", () => {
        expect(createWorld([], undefined, [deployOf(3, 4, "silo")]).handler.plan(deploy())).toBeUndefined();
      });
    });

    describe("the units there are", () => {
      it("is false when a unit is on the outpost", () => {
        expect(createWorld([existing("unit-1", 3, 4)]).handler.plan(deploy())).toBeUndefined();
      });

      it("is false when a unit of the same player is on the outpost", () => {
        expect(createWorld([existing("unit-1", 3, 4, "g1", "p1")]).handler.plan(deploy())).toBeUndefined();
      });

      it("is true when the units are on other squares", () => {
        expect(createWorld([existing("unit-1", 3, 5), existing("unit-2", 4, 4), existing("unit-3", 0, 0)]).handler.plan(deploy())).toBeDefined();
      });

      it("is true when the unit on that square is in another game", () => {
        expect(createWorld([existing("unit-1", 3, 4, "g2")]).handler.plan(deploy())).toBeDefined();
      });

      it("is false when the player already has as many units as the units max of the game's definition", () => {
        const units = [existing("unit-1", 0, 0, "g1", "p1"), existing("unit-2", 0, 1, "g1", "p1")];
        expect(createWorld(units).handler.plan(inSmallGame())).toBeUndefined();
      });

      it("is true below the units max, counting only the units of the player", () => {
        const units = [existing("unit-1", 0, 0, "g1", "p1"), existing("unit-2", 0, 1), existing("unit-3", 0, 2)];
        expect(createWorld(units).handler.plan(inSmallGame())).toBeDefined();
      });
    });

    describe("the game", () => {
      it("is false when the outpost is in another game", () => {
        expect(createWorld().handler.plan(deploy({ where: outpost(3, 4, "p1", "g2") }))).toBeUndefined();
      });

      it("is false when the action is for another game than the outpost is in", () => {
        expect(createWorld().handler.plan(deploy({ gameId: "g2" }))).toBeUndefined();
      });

      it("is false when the game's definition is not known", () => {
        expect(createWorld().handler.plan({ ...deploy(), game: { ...game(), definition: key("game", "unknown") } })).toBeUndefined();
      });
    });

    describe("what is deployed", () => {
      it("is false for a unit that is not defined", () => {
        expect(createWorld().handler.plan(deploy({ what: key("unit", "ghost") }))).toBeUndefined();
      });

      it.each([["an attack", key("attack", "cannon")], ["an outpost", key("outpost", "factory")]])("is false for the definition of %s, which is not a unit", (_name, what) => {
        const { handler, requested } = createWorld();
        expect(handler.plan(deploy({ what }))).toBeUndefined();
        expect(requested).toEqual([]);
      });

      it("is false for a unit one of whose attacks is not defined", () => {
        expect(createWorld().handler.plan(deploy({ what: key("unit", "artillery") }))).toBeUndefined();
      });
    });

    describe("lookups", () => {
      it("asks for the unit, then for the game, then for the deploy definition of the outpost, then for each of the unit's attacks in order", () => {
        const { handler, requested } = createWorld();
        handler.plan(deploy());
        expect(requested).toEqual([key("unit", "tank"), key("game", "2-player"), key("deploy", "factory"), key("attack", "cannon"), key("attack", "machine-gun")]);
      });

      it("asks for no attack when the player cannot deploy", () => {
        const { handler, requested } = withFunds(0);
        handler.plan(deploy());
        expect(requested).toEqual([key("unit", "tank")]);
      });

      it("asks for nothing when the game is not the one of the outpost", () => {
        const { handler, requested } = createWorld();
        handler.plan(deploy({ gameId: "g2" }));
        expect(requested).toEqual([]);
      });
    });

    it("changes nothing and saves nothing", () => {
      const { handler, saves } = createWorld();
      const actionInput = deploy();
      const before = structuredClone(actionInput);
      handler.plan(actionInput);
      expect(actionInput).toEqual(before);
      expect(saves).toEqual([]);
    });
  });

  describe("preview", () => {
    it("gives the result of the deploy, when it can be carried out: the new unit, its move, its attacks, and the player with the unit's cost spent", () => {
      expect(createWorld().handler.preview(createWorld().handler.plan(deploy())!)).toMatchObject({
        player: { identifier: { id: "p1" }, funds: 3000 }, // a tank costs 7000
        unit: { identifier: { id: "unit-1" }, definition: { scope: "unit", name: "tank" } },
        move: { identifier: { unitId: "unit-1" } },
        attacks: [{ identifier: { unitId: "unit-1" } }, { identifier: { unitId: "unit-1" } }],
      });
    });

    it("gives the new unit as moved and acted, so it can neither move nor act until its player's next turn", () => {
      const { handler } = createWorld();
      const plan = handler.plan(deploy())!;
      expect(plan.unit).toMatchObject({ moved: false, acted: false });
      expect(handler.preview(plan).unit).toMatchObject({ moved: true, acted: true });
    });

    it("spends no funds: it saves no player", () => {
      const { handler, saved } = createWorld();
      handler.preview(handler.plan(deploy())!);
      expect(saved("player")).toEqual([]);
    });

    it("saves nothing", () => {
      const { handler, saves } = createWorld();
      handler.preview(handler.plan(deploy())!);
      expect(saves).toEqual([]);
    });

    it("does not change the action it was given", () => {
      const actionInput = deploy();
      const before = structuredClone(actionInput);
      createWorld().handler.preview(createWorld().handler.plan(actionInput)!);
      expect(actionInput).toEqual(before);
    });

    it("gives the same result every time, since nothing is spent", () => {
      const { handler } = withFunds(7000);
      const actionInput = deploy();
      expect(handler.preview(handler.plan(actionInput)!)).toEqual(handler.preview(handler.plan(actionInput)!));
      expect(handler.plan(actionInput)).toBeDefined();
    });

    it.each([
      ["the player whose turn it is does not control the outpost", () => ({ world: createWorld(), actionInput: deploy({ gameTurn: 1 }) })],
      ["no player has the turn", () => ({ world: createWorld(), actionInput: deploy({ gameTurn: 5 }) })],
      ["the outpost is controlled by another player", () => ({ world: createWorld(), actionInput: deploy({ where: outpost(3, 4, "p2") }) })],
      ["the outpost is controlled by nobody", () => ({ world: createWorld(), actionInput: deploy({ where: outpost(3, 4, null) }) })],
      ["the player cannot afford the unit", () => ({ world: withFunds(6999), actionInput: deploy() })],
      ["the unit is not defined", () => ({ world: createWorld(), actionInput: deploy({ what: key("unit", "ghost") }) })],
      ["the player whose turn it is is in another game", () => ({ world: createWorld([], [player("p1", 0, 10000, "g2")]), actionInput: deploy() })],
      ["the outpost deploys no units", () => ({ world: createWorld(), actionInput: deploy({ where: outpost(3, 4, "p1", "g1", null) }) })],
      ["the deploy definition of the outpost does not allow the unit", () => ({ world: createWorld([], undefined, [deployOf(3, 4, "airport")]), actionInput: deploy() })],
    ])("gives nothing when %s", (_reason, build) => {
      const { world: { handler, saves }, actionInput } = build();
      expect(handler.plan(actionInput)).toBeUndefined();
      expect(saves).toEqual([]);
    });

    it("gives nothing when a unit is on the outpost", () => {
      const { handler } = createWorld([existing("unit-1", 3, 4)]);
      expect(handler.plan(deploy())).toBeUndefined();
    });
  });

  describe("execute", () => {
    it("gives the result of the preview, once committed", () => {
      const actionInput = () => deploy({ what: key("unit", "infantry") });
      const existingUnits = () => [existing("unit-1", 0, 0)];
      const { handler } = withFunds(2500, existingUnits());
      expect(executePlan(withFunds(2500, existingUnits()).handler, withFunds(2500, existingUnits()).handler.plan(actionInput())!)).toEqual(handler.preview(handler.plan(actionInput())!));
    });

    it("gives the result of the deploy, with its name", () => {
      expect(executePlan(createWorld().handler, createWorld().handler.plan(deploy())!)).toMatchObject({
        name: DEPLOY_ACTION,
        player: { identifier: { id: "p1" }, funds: 3000 }, // a tank costs 7000
        unit: { identifier: { id: "unit-1" } },
      });
    });

    it("gives the unit it saved", () => {
      const { handler, saved } = createWorld([existing("unit-4", 0, 0)]);
      const result = executePlan(handler, handler.plan(deploy())!);
      expect(result.unit).toEqual(saved("unit")[0]);
      expect((saved("unit")[0] as UnitObject).identifier.id).toBe("unit-5");
    });

    describe("the new unit", () => {
      it("is saved, once", () => {
        const { handler, saved } = createWorld();
        executePlan(handler, handler.plan(deploy())!);
        expect(saved("unit")).toHaveLength(1);
      });

      it("is on the position of the outpost", () => {
        expect(deployed(createWorld(), deploy({ where: outpost(3, 4) })).position).toEqual({ x: 3, y: 4 });
      });

      it("is the player's whose turn it is", () => {
        expect(deployed(createWorld(), deploy()).playerId).toBe("p1");
        expect(deployed(createWorld(), deploy({ gameTurn: 1, where: outpost(3, 4, "p2") })).playerId).toBe("p2");
      });

      it("is the player's of its own game, not of another game with the turn", () => {
        expect(deployed(createWorld([], [player("p9", 0, 10000, "g2"), player("p1", 0)]), deploy()).playerId).toBe("p1");
      });

      it("is of the kind asked for, with the health a new unit has, as moved and acted", () => {
        expect(deployed(createWorld(), deploy())).toEqual({
          identifier: { id: "unit-1", gameId: "g1" },
          definition: key("unit", "tank"),
          position: { x: 3, y: 4 },
          moved: true,
          acted: true,
          health: 100,
          playerId: "p1",
          moveId: "move-1",
          attackIds: ["attack-1", "attack-2"],
          transportId: undefined,
        });
      });

      it("has an attack for each attack of its kind, and none for a kind with none", () => {
        expect(deployed(createWorld(), deploy({ what: key("unit", "infantry") })).attackIds).toEqual(["attack-1"]);
        expect(deployed(createWorld(), deploy({ what: key("unit", "recon") })).attackIds).toEqual([]);
      });

      it("holds a transport for a kind that names a transport definition, and none for a kind that names none", () => {
        expect(deployed(createWorld(), deploy({ what: key("unit", "apc") })).transportId).toBe("transport-1");
        expect(deployed(createWorld(), deploy()).transportId).toBeUndefined();
      });

      it("holds a supply for a kind that names a supply definition, and none for a kind that names none", () => {
        expect(deployed(createWorld(), deploy({ what: key("unit", "apc") })).supplyId).toBe("supply-1");
        expect(deployed(createWorld(), deploy()).supplyId).toBeUndefined();
      });

      it("has its own position, not the outpost's", () => {
        const where = outpost(3, 4);
        const unit = deployed(createWorld(), deploy({ where }));
        expect(unit.position).not.toBe(where.position);
        unit.position.x = 99;
        expect(where.position).toEqual({ x: 3, y: 4 });
      });

      it("has its own definition key, not the one of the action", () => {
        const what = key("unit", "tank");
        const unit = deployed(createWorld(), deploy({ what }));
        expect(unit.definition).toEqual(what);
        expect(unit.definition).not.toBe(what);
      });
    });

    describe("the id of the new unit", () => {
      const idAfter = (units: UnitObject[]) => deployed(createWorld(units), deploy()).identifier.id;

      it("is unit-1 when there are no units", () => {
        expect(idAfter([])).toBe("unit-1");
      });

      it("is the one after the highest, not after the last or the number of units", () => {
        expect(idAfter([existing("unit-1", 0, 0), existing("unit-5", 0, 1), existing("unit-2", 0, 2)])).toBe("unit-6");
      });

      it("is after a number of two digits", () => {
        expect(idAfter([existing("unit-9", 0, 0), existing("unit-10", 0, 1)])).toBe("unit-11");
      });

      it("leaves out the ids that are not unit-<number>", () => {
        expect(idAfter([existing("unit-3", 0, 0), existing("unit-x", 0, 1), existing("tank-9", 0, 2), existing("unit-4a", 0, 3), existing("a-unit-8", 0, 4)])).toBe("unit-4");
      });

      it("leaves out the units of other games", () => {
        expect(idAfter([existing("unit-2", 0, 0), existing("unit-7", 0, 1, "g2")])).toBe("unit-3");
      });
    });

    it("saves a move object of the move of the kind, with a full tank, for the new unit", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy())!);
      expect(saved("move")).toEqual([
        { identifier: { id: "move-1", gameId: "g1", unitId: "unit-1" }, definition: key("move", "foot"), fuel: 60 },
      ] satisfies MoveObject[]);
    });

    it.each([["infantry", 99], ["recon", 80], ["tank", 60]])("saves the move of a %s with its full tank: %i fuel", (name, fuel) => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy({ what: key("unit", name) }))!);
      expect((saved("move") as MoveObject[]).map((move) => move.fuel)).toEqual([fuel]);
    });

    it("gives the move object the id that the unit holds, and the unit's id", () => {
      const { handler, saved } = createWorld([existing("unit-4", 0, 0)]);
      executePlan(handler, handler.plan(deploy())!);
      const [unit] = saved("unit") as UnitObject[];
      const [move] = saved("move") as MoveObject[];
      expect(move.identifier).toEqual({ id: unit.moveId, gameId: "g1", unitId: unit.identifier.id });
    });

    it("saves an attack object for each attack of the kind, full, for the new unit", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy())!);
      expect(saved("attack")).toEqual([
        { identifier: { id: "attack-1", gameId: "g1", unitId: "unit-1" }, definition: key("attack", "cannon"), ammo: 9 },
        { identifier: { id: "attack-2", gameId: "g1", unitId: "unit-1" }, definition: key("attack", "machine-gun"), ammo: 99 },
      ] satisfies AttackObject[]);
    });

    it("gives the attack objects the ids that the unit lists, and the unit's id", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy({ what: key("unit", "tank") }))!);
      const [unit] = saved("unit") as UnitObject[];
      const attacks = saved("attack") as AttackObject[];
      expect(attacks.map((attack) => attack.identifier.id)).toEqual(unit.attackIds);
      expect(attacks.every((attack) => attack.identifier.unitId === unit.identifier.id)).toBe(true);
    });

    it("saves an attack with a capacity of zero with no rounds", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy({ what: key("unit", "zero") }))!);
      expect((saved("attack") as AttackObject[]).map((attack) => attack.ammo)).toEqual([0]);
    });

    it("saves no attack objects for a kind with no attacks", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy({ what: key("unit", "recon") }))!);
      expect(saved("attack")).toEqual([]);
    });

    it("saves a transport object of the transport definition of the kind, holding no units, with the id the unit holds and the unit's id", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy({ what: key("unit", "apc") }))!);
      expect(saved("transport")).toEqual([{ identifier: { id: "transport-1", gameId: "g1", unitId: "unit-1" }, definition: key("transport", "apc"), unitIds: [] }]);
    });

    it("saves no transport object for a kind that names no transport definition", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy())!);
      expect(saved("transport")).toEqual([]);
    });

    it("saves a supply object of the supply definition of the kind, with the id the unit holds and the unit's id", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy({ what: key("unit", "apc") }))!);
      expect(saved("supply")).toEqual([{ identifier: { id: "supply-1", gameId: "g1", unitId: "unit-1" }, definition: key("supply", "apc") }]);
    });

    it("saves no supply object for a kind that names no supply definition", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy())!);
      expect(saved("supply")).toEqual([]);
    });

    it("saves the player whose turn it is, with the funds that are left", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy())!);
      expect(saved("player")).toEqual([{ ...player("p1", 0, 10000), funds: 3000 }]); // a tank costs 7000
    });

    it("saves the player of the second turn, and not the first, on their turn", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy({ gameTurn: 1, where: outpost(3, 4, "p2") }))!);
      expect(saved("player")).toEqual([{ ...player("p2", 1, 10000), funds: 3000 }]);
    });

    it("can use all the funds there are", () => {
      const { handler, saved } = withFunds(7000);
      executePlan(handler, handler.plan(deploy())!);
      expect((saved("player")[0] as PlayerObject).funds).toBe(0);
    });

    it("leaves the funds of the other player as they were", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(deploy())!);
      expect((saved("player") as PlayerObject[]).map((saved) => saved.identifier.id)).toEqual(["p1"]);
    });

    it("saves the unit, then its move, then its attacks, then the player", () => {
      const { handler, saves } = createWorld();
      executePlan(handler, handler.plan(deploy())!);
      expect(saves.map((save) => save.scope)).toEqual(["unit", "move", "attack", "attack", "player"]);
    });

    it("saves the transport and then the supply of an APC after its attacks, before the player", () => {
      const { handler, saves } = createWorld();
      executePlan(handler, handler.plan(deploy({ what: key("unit", "apc") }))!);
      expect(saves.map((save) => save.scope)).toEqual(["unit", "move", "transport", "supply", "player"]);
    });

    it("does not save the outpost, nor any terrain", () => {
      const { handler, saves } = createWorld();
      executePlan(handler, handler.plan(deploy())!);
      expect(saves.map((save) => save.scope)).not.toContain("outpost");
      expect(saves.map((save) => save.scope)).not.toContain("terrain");
    });

    it("does not change the action it was given", () => {
      const { handler } = createWorld();
      const actionInput = deploy();
      const before = structuredClone(actionInput);
      executePlan(handler, handler.plan(actionInput)!);
      expect(actionInput).toEqual(before);
    });

    it("keeps a square from being deployed on twice: the new unit is there", () => {
      const { handler, saved } = withFunds(20000);
      executePlan(handler, handler.plan(deploy())!);
      expect(saved("unit")).toHaveLength(1);
      const again = deploy();
      expect(handler.plan(again)).toBeUndefined();
    });

    it("gives the next unit the next id, and takes the funds that are left", () => {
      const { handler, saved } = withFunds(9000);
      executePlan(handler, handler.plan(deploy({ where: outpost(1, 1), what: key("unit", "infantry") }))!);
      executePlan(handler, handler.plan(deploy({ where: outpost(2, 1), what: key("unit", "infantry") }))!);
      expect((saved("unit") as UnitObject[]).map((unit) => unit.identifier.id)).toEqual(["unit-1", "unit-2"]);
      expect((saved("player") as PlayerObject[]).map((player) => player.funds)).toEqual([8000, 7000]);
    });

    it("stops when the funds run out", () => {
      const { handler, saved } = withFunds(1500);
      executePlan(handler, handler.plan(deploy({ where: outpost(1, 1), what: key("unit", "infantry") }))!);
      expect((saved("player")[0] as PlayerObject).funds).toBe(500);
      expect(handler.plan(deploy({ where: outpost(2, 1), what: key("unit", "infantry") }))).toBeUndefined();
    });

    it.each([
      ["the player whose turn it is does not control the outpost", () => ({ world: createWorld(), actionInput: deploy({ gameTurn: 1 }) })],
      ["no player has the turn", () => ({ world: createWorld(), actionInput: deploy({ gameTurn: 5 }) })],
      ["the outpost is controlled by another player", () => ({ world: createWorld(), actionInput: deploy({ where: outpost(3, 4, "p2") }) })],
      ["the player cannot afford the unit", () => ({ world: withFunds(6999), actionInput: deploy() })],
      ["the outpost is in another game", () => ({ world: createWorld(), actionInput: deploy({ where: outpost(3, 4, "p1", "g2") }) })],
      ["a unit of the kind has an attack that is not defined", () => ({ world: createWorld(), actionInput: deploy({ what: key("unit", "artillery") }) })],
      ["the outpost deploys no units", () => ({ world: createWorld(), actionInput: deploy({ where: outpost(3, 4, "p1", "g1", null) }) })],
      ["the deploy definition of the outpost does not allow the unit", () => ({ world: createWorld([], undefined, [deployOf(3, 4, "airport")]), actionInput: deploy() })],
    ])("gives nothing and saves nothing when %s", (_reason, build) => {
      const { world: { handler, saves }, actionInput } = build();
      expect(handler.plan(actionInput)).toBeUndefined();
      expect(saves).toEqual([]);
    });

    it("saves nothing when a unit is on the outpost", () => {
      const { handler, saves } = createWorld([existing("unit-1", 3, 4)]);
      expect(handler.plan(deploy())).toBeUndefined();
      expect(saves).toEqual([]);
    });
  });
});
