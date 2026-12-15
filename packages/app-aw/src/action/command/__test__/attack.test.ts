import type {
  BaseObject,
  Definition,
  DefinitionKey,
  DefinitionService,
  Id,
  ObjectService,
} from "@tac-tics/api";
import {
  AppScope,
  type AttackActionInput,
  type AttackDefinition,
  type AttackObject,
  type GameObject,
  type OutpostObject,
  type PlayerObject,
  type StealthDefinition,
  type TeamObject,
  type TerrainObject,
  type TransportObject,
  type UnitDefinition,
  type UnitObject,
  type UnitReferenceId,
} from "@tac-tics/api-aw";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "../../../__test__/config";
import { AWDefinitionServiceImpl } from "../../../definition/service";
import { AWObjectServiceImpl } from "../../../object/service";
import { executePlan } from "../../__test__/execute";
import { ATTACK_ACTION, AttackActionHandlerImpl } from "../attack";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });
const unitKey = (name: string) => key("unit", name);
const attackKey = (name: string) => key("attack", name);

const attackDefinition = (
  name: string,
  { damage, ammoMax = 9, range = [1, 1] }: { damage: Record<string, number>; ammoMax?: number; range?: [number, number] },
): AttackDefinition => ({
  definition: attackKey(name),
  ammoMax,
  rangeMin: range[0],
  rangeMax: range[1],
  damage: Object.entries(damage).map(([unit, amount]) => ({ unit: unitKey(unit), damage: amount })),
});

/** The definition of the unit `name`, as far as an attack reads it: whether it ignores the defense of the square under it. */
const unitDefinition = (name: string, ignoreDefense: boolean): Definition & Pick<UnitDefinition, "ignoreDefense"> => ({ definition: unitKey(name), ignoreDefense });

/** The stealth of every unit in stealth: only artillery and tanks can attack it. */
const stealthDefinition: StealthDefinition = { definition: key("stealth", "dive"), cost: 5, allowed: [{ unit: unitKey("artillery") }, { unit: unitKey("tank") }] };

const definitions: Definition[] = [
  attackDefinition("tank1", { damage: { recon: 85, tank: 55 } }), // cannon, 9 rounds: cannot hit infantry
  attackDefinition("tank2", { damage: { infantry: 75, recon: 40, copter: 65 }, ammoMax: 99 }), // machine gun, 99 rounds
  attackDefinition("infantry", { damage: { infantry: 55 }, ammoMax: 99 }),
  attackDefinition("artillery", { damage: { infantry: 90, tank: 70 }, range: [2, 3] }),
  attackDefinition("toy", { damage: { infantry: 0 }, ammoMax: 99 }), // has an entry for infantry, but it does no damage
  // an entry whose key has the name "infantry" but is not a unit: it must not count as an entry for the infantry unit
  { ...attackDefinition("lookalike", { damage: {}, ammoMax: 99 }), damage: [{ unit: key("terrain", "infantry"), damage: 50 }] },
  attackDefinition("pinprick", { damage: { infantry: 1 }, ammoMax: 99 }), // the smallest damage there is
  attackDefinition("negative", { damage: { infantry: -5 }, ammoMax: 99 }), // an entry that would heal: not damage
  attackDefinition("empty", { damage: { infantry: 30 }, ammoMax: 0 }), // a capacity of zero rounds: it never has one to fire
  ...[["terrain", "road", 0], ["terrain", "plain", 1], ["terrain", "woods", 2], ["terrain", "mountain", 4], ["outpost", "city", 3], ["outpost", "headquarters", 4]].map(
    ([scope, name, defense]) => ({ definition: key(scope as string, name as string), defense }),
  ),
  unitDefinition("copter", true), // an air unit: no defense from any square
  unitDefinition("recon", false),
  stealthDefinition,
];

/** The attack objects that the attacker and the target each have: id, attack definition, and ammo when full. "orphan" has no definition. */
const attackObjects: [id: string, definition: string, fullAmmo: number][] = [
  ["cannon", "tank1", 9],
  ["mg", "tank2", 99],
  ["rifle", "infantry", 99],
  ["gun", "artillery", 9],
  ["toy", "toy", 99],
  ["lookalike", "lookalike", 99],
  ["pinprick", "pinprick", 99],
  ["negative", "negative", 99],
  ["empty", "empty", 0],
  ["orphan", "missing", 9],
];

/** Which attack objects each kind of attacking unit has, primary weapon first. */
const loadouts: Record<string, string[]> = {
  tank: ["cannon", "mg"],
  infantry: ["rifle"],
  artillery: ["gun"],
  mixed: ["gun", "mg"], // artillery 2-3, then a machine gun
  harmless: ["toy"],
  "harmless-then-armed": ["toy", "mg"],
  lookalike: ["lookalike"],
  pinprick: ["pinprick"],
  negative: ["negative"],
  empty: ["empty"],
  ghost: ["nope"], // an id no attack object has
  "ghost-then-armed": ["nope", "mg"],
  orphaned: ["orphan"],
  "orphan-then-armed": ["orphan", "mg"],
  "half-orphan": ["mg", "orphan"],
  unarmed: [],
};

const storeKey = (id: UnitReferenceId) => `${id.gameId}:${id.unitId}:${id.id}`;

/** The players of the game: p1, whose turn it is, and p2. */
const players: PlayerObject[] = [
  { identifier: { id: "p1", gameId: "g1" }, definition: key("player", "orange-star"), order: 0, funds: 0, defeated: false },
  { identifier: { id: "p2", gameId: "g1" }, definition: key("player", "blue-moon"), order: 1, funds: 0, defeated: false },
];

/**
 * A definition service and an object service, holding the attack objects of the attacker and the target, `players`, `units`, `transports`, the `squares` of
 * terrain and outposts and the `teams`, none by default, that remember what they were asked for. Units can be saved too, but are only remembered: `savedUnits`.
 * Each player also holds a unit far from the fight, so an attack that destroys a unit leaves its player another, and defeats no one.
 */
function createWorld(ammo: Record<string, number> = {}, units: UnitObject[] = [], transports: TransportObject[] = [], squares: (TerrainObject | OutpostObject)[] = [], teams: TeamObject[] = []) {
  const reserves = players.map(({ identifier }) => unit(`reserve-${identifier.id}`, "infantry", { playerId: identifier.id, x: 99, y: 99 }));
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

  const stored = new Map<string, AttackObject>(
    ["attacker", "target"].flatMap((unitId) =>
      attackObjects.map(([id, definition, fullAmmo]): [string, AttackObject] => [
        `g1:${unitId}:${id}`,
        { identifier: { id, gameId: "g1", unitId }, definition: attackKey(definition), ammo: ammo[id] ?? fullAmmo },
      ]),
    ),
  );
  const loaded: UnitReferenceId[] = [];
  const saved: AttackObject[] = [];
  const savedUnits: UnitObject[] = [];
  const deletedUnits: Id[] = [];
  const deletedMoves: UnitReferenceId[] = [];
  const deletedAttacks: UnitReferenceId[] = [];
  const deletedTransports: UnitReferenceId[] = [];
  const deletedCaptures: UnitReferenceId[] = [];
  const deletedSupplies: UnitReferenceId[] = [];
  /** The scope of every save, in the order the saves were made. */
  const saves: string[] = [];
  /** The scope of every delete, in order. */
  const deletes: string[] = [];
  /** Every save and delete, as "save unit", "delete unit" and so on, in order. */
  const calls: string[] = [];
  /** Fails the test if the handler asks for objects of a scope other than attack. */
  const attackOnly = (scope: string) => {
    if (scope !== "attack") {
      throw new Error(`unexpected scope "${scope}"`);
    }
  };
  const objectService: ObjectService = {
    loadAll<O extends BaseObject<Id>>(scope: string) {
      if (scope === "terrain") {
        return new Map(squares.filter(({ definition }) => definition.scope === "terrain").map((square) => [square.identifier, square])) as unknown as Map<O["identifier"], O>;
      }
      attackOnly(scope);
      return new Map([...stored.values()].map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string) {
      if (scope === "player") {
        return new Map(players.filter(({ identifier }) => identifier.gameId === gameId).map((player) => [player.identifier, player])) as unknown as Map<O["identifier"], O>;
      }
      if (scope === "transport") {
        return new Map(transports.filter(({ identifier }) => identifier.gameId === gameId).map((transport) => [transport.identifier, transport])) as unknown as Map<O["identifier"], O>;
      }
      if (scope === "team") {
        return new Map(teams.filter(({ identifier }) => identifier.gameId === gameId).map((team) => [team.identifier, team])) as unknown as Map<O["identifier"], O>;
      }
      if (scope === "unit") {
        return new Map([...units, ...reserves].filter(({ identifier }) => identifier.gameId === gameId).map((unit) => [unit.identifier, unit])) as unknown as Map<O["identifier"], O>;
      }
      if (scope === "win") {
        return new Map() as Map<O["identifier"], O>;
      }
      if (scope === "outpost") {
        const outposts = squares.filter((square): square is OutpostObject => square.definition.scope === "outpost" && "gameId" in square.identifier && square.identifier.gameId === gameId);
        return new Map(outposts.map((outpost) => [outpost.identifier, outpost])) as unknown as Map<O["identifier"], O>;
      }
      attackOnly(scope);
      return new Map([...stored.values()].filter(({ identifier }) => identifier.gameId === gameId).map((object) => [object.identifier, object])) as unknown as Map<O["identifier"], O>;
    },
    save<O extends BaseObject<Id>>(scope: string, object: O) {
      saves.push(scope);
      calls.push(`save ${scope}`);
      if (scope === "unit") {
        savedUnits.push(object as unknown as UnitObject);
        return object.identifier;
      }
      attackOnly(scope);
      const attack = object as unknown as AttackObject;
      saved.push(attack);
      stored.set(storeKey(attack.identifier), attack);
      return object.identifier;
    },
    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      if (scope === "unit") {
        return units.find((unit) => unit.identifier.id === identifier.id && unit.identifier.gameId === (identifier as UnitReferenceId).gameId) as unknown as O | undefined;
      }
      if (scope === "stealth") {
        const { id, gameId, unitId } = identifier as UnitReferenceId;
        const hidden = units.some((unit) => unit.identifier.id === unitId && unit.identifier.gameId === gameId && unit.stealthId === id);
        return (hidden ? { identifier: { id, gameId, unitId }, definition: key("stealth", "dive") } : undefined) as unknown as O | undefined;
      }
      if (scope === "transport") {
        const { id, gameId, unitId } = identifier as UnitReferenceId;
        return transports.find((transport) => transport.identifier.id === id && transport.identifier.gameId === gameId && transport.identifier.unitId === unitId) as unknown as O | undefined;
      }
      if (["move", "capture", "supply"].includes(scope)) {
        return undefined;
      }
      attackOnly(scope);
      loaded.push(identifier as UnitReferenceId);
      return stored.get(storeKey(identifier as UnitReferenceId)) as unknown as O | undefined;
    },
    saveAll: () => {
      throw new Error("unexpected saveAll");
    },
    saveAllForGame: () => {
      throw new Error("unexpected saveAllForGame");
    },
    delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]) {
      deletes.push(scope);
      calls.push(`delete ${scope}`);
      if (scope === "unit") {
        deletedUnits.push(identifier);
        return undefined;
      }
      if (scope === "move") {
        deletedMoves.push(identifier as UnitReferenceId);
        return undefined;
      }
      if (scope === "capture") {
        deletedCaptures.push(identifier as UnitReferenceId);
        return undefined;
      }
      if (scope === "supply") {
        deletedSupplies.push(identifier as UnitReferenceId);
        return undefined;
      }
      if (scope === "transport") {
        const { id, gameId, unitId } = identifier as UnitReferenceId;
        deletedTransports.push(identifier as UnitReferenceId);
        return transports.find((transport) => transport.identifier.id === id && transport.identifier.gameId === gameId && transport.identifier.unitId === unitId) as unknown as O | undefined;
      }
      attackOnly(scope);
      deletedAttacks.push(identifier as UnitReferenceId);
      const object = stored.get(storeKey(identifier as UnitReferenceId));
      stored.delete(storeKey(identifier as UnitReferenceId));
      return object as unknown as O | undefined;
    },
  };

  return { handler: new AttackActionHandlerImpl(objectService, definitionService), requested, loaded, saved, savedUnits, deletedUnits, deletedMoves, deletedAttacks, deletedTransports, deletedCaptures, deletedSupplies, saves, deletes, calls, stored };
}

const game = (id = "g1"): GameObject => ({ identifier: { id }, definition: key("game", "2-player"), turn: 0, playerTurn: 0, mapId: "m1", winId: undefined });

type UnitOptions = { attack?: string[]; health?: number; gameId?: string; playerId?: string; x?: number; y?: number; transportId?: string; captureId?: string; supplyId?: string; stealthId?: string };

const unit = (
  id: string,
  definition: string,
  { attack = [], health = 100, gameId = "g1", playerId = id === "attacker" ? "p1" : "p2", x = id === "attacker" ? 0 : 1, y = 0, transportId = undefined, captureId = undefined, supplyId = undefined, stealthId = undefined }: UnitOptions = {},
): UnitObject => ({
  identifier: { id, gameId },
  definition: unitKey(definition),
  position: { x, y },
  playerId,
  health,
  attackIds: attack,
  transportId,
  captureId,
  supplyId,
  stealthId,
  moved: false,
  acted: false,
  moveId: "walk",
});

/** The attacker (player p1, at 0,0) is one of the kinds in `loadouts`. */
const attacker = (kind: string, options: UnitOptions = {}) => unit("attacker", kind, { attack: loadouts[kind], ...options });
/** The target (player p2) is one square to the right of the attacker unless said otherwise. */
const target = (definition: string, options: UnitOptions = {}) => unit("target", definition, options);
/** The transport of the transporter `unitId`, in the game `gameId`, holding the units `unitIds`. */
const transportOf = (unitId: string, unitIds: string[] = [], gameId = "g1"): TransportObject => ({
  identifier: { id: "transport-1", gameId, unitId },
  definition: key("transport", "apc"),
  unitIds,
});

const attack = (from: UnitObject, to: UnitObject, gameId = "g1"): AttackActionInput => ({
  name: ATTACK_ACTION,
  game: game(gameId),
  unit: from,
  target: to,
});

/** The attack of `from` on `to` on the turn of the player of the order `playerTurn`. */
const attackOnTurn = (from: UnitObject, to: UnitObject, playerTurn: number): AttackActionInput => ({ ...attack(from, to), game: { ...game(), playerTurn } });

/** The static terrain of the kind `name` at (`x`, 0) of the map `mapId`. */
const terrainAt = (name: string, x = 1, mapId = "m1"): TerrainObject => ({ identifier: { id: `${name}-${x}`, mapId }, definition: key("terrain", name), position: { x, y: 0 } });
/** The outpost of the kind `name` at (`x`, 0) of the game `gameId`. */
const outpostAt = (name: string, x = 1, gameId = "g1"): OutpostObject => ({ identifier: { id: `${name}-${x}`, gameId }, definition: key("outpost", name), position: { x, y: 0 }, playerId: undefined, deployId: undefined });

/** The teams of a game of teams: p1 and p3 on team-1, and p2 on team-2. */
const teams: TeamObject[] = [
  { identifier: { id: "team-1", gameId: "g1" }, definition: key("team", "2-player"), playerIds: ["p1", "p3"] },
  { identifier: { id: "team-2", gameId: "g1" }, definition: key("team", "2-player"), playerIds: ["p2"] },
];

/** The saved units that are the target, leaving out the attacker. */
const savedTargets = (savedUnits: UnitObject[]) => savedUnits.filter((unit) => unit.identifier.id === "target");

describe("ATTACK_ACTION", () => {
  it("is the action named attack", () => {
    expect(ATTACK_ACTION).toBe("attack");
  });
});

describe("AttackActionHandlerImpl", () => {
  describe("plan", () => {
    it("is true for a unit of another player whose attack reaches the target and damages it", () => {
      const { handler } = createWorld();
      expect(handler.plan(attack(attacker("infantry"), target("infantry")))).toBeDefined();
    });

    describe("teams, turn and game", () => {
      it("is false when it is not the turn of the attacker's player", () => {
        const { handler } = createWorld();
        expect(handler.plan(attackOnTurn(attacker("infantry"), target("infantry"), 1))).toBeUndefined();
      });

      it("is false when no player has the order of the turn", () => {
        const { handler } = createWorld();
        expect(handler.plan(attackOnTurn(attacker("infantry"), target("infantry"), 2))).toBeUndefined();
      });

      it("is false when the target belongs to the same player", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("infantry", { playerId: "p1" }), target("infantry", { playerId: "p1" })))).toBeUndefined();
      });

      it("is false when the target belongs to a teammate of the attacker's player", () => {
        const { handler } = createWorld({}, [], [], [], teams);
        expect(handler.plan(attack(attacker("infantry"), target("infantry", { playerId: "p3" })))).toBeUndefined();
      });

      it("is true when the target belongs to a player on another team", () => {
        const { handler } = createWorld({}, [], [], [], teams);
        expect(handler.plan(attack(attacker("infantry"), target("infantry")))).toBeDefined();
      });

      it("is false when the attacker is not in the action's game", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("infantry", { gameId: "g2" }), target("infantry")))).toBeUndefined();
      });

      it("is false when the target is not in the action's game", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("infantry"), target("infantry", { gameId: "g2" })))).toBeUndefined();
      });
    });

    describe("transported units", () => {
      it("is false when the attacker is transported by a transporter", () => {
        const { handler } = createWorld({}, [], [transportOf("transporter", ["attacker"])]);
        expect(handler.plan(attack(attacker("infantry"), target("infantry")))).toBeUndefined();
      });

      it("is false when the target is transported by a transporter", () => {
        const { handler } = createWorld({}, [], [transportOf("transporter", ["target"])]);
        expect(handler.plan(attack(attacker("infantry"), target("infantry")))).toBeUndefined();
      });

      it("is true when only a transporter of another game holds units with their ids", () => {
        const { handler } = createWorld({}, [], [transportOf("transporter", ["attacker", "target"], "g2")]);
        expect(handler.plan(attack(attacker("infantry"), target("infantry")))).toBeDefined();
      });

      it("is true when the attacker or the target carries units itself", () => {
        const { handler } = createWorld({}, [unit("rider", "infantry", { playerId: "p1" }), unit("passenger", "infantry")], [transportOf("attacker", ["rider"]), transportOf("target", ["passenger"])]);
        expect(handler.plan(attack(attacker("infantry", { transportId: "transport-1" }), target("infantry", { transportId: "transport-1" })))).toBeDefined();
      });
    });

    describe("attack", () => {
      it("is false when none of the unit's attacks has an entry for the target", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("tank"), target("apc")))).toBeUndefined();
      });

      it("is false when the unit has no attack at all", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("unarmed"), target("infantry")))).toBeUndefined();
      });

      it("is true when only the secondary attack has an entry for the target", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("tank"), target("infantry")))).toBeDefined();
      });

      it("is false when the only entry for the target does no damage", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("harmless"), target("infantry")))).toBeUndefined();
      });

      it("only counts an entry whose whole key matches the target's definition, not just its name", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("lookalike"), target("infantry")))).toBeUndefined();
      });

      it("counts an entry that does 1 damage: any damage above zero is enough", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("pinprick"), target("infantry")))).toBeDefined();
      });

      it("does not count an entry with negative damage", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("negative"), target("infantry")))).toBeUndefined();
      });

      it("skips an entry that does no damage and uses an attack that does", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("harmless-then-armed"), target("infantry")))).toBeDefined();
      });

      it("is false when the unit lists an attack object that does not exist", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("ghost"), target("infantry")))).toBeUndefined();
      });

      it("is false when the definition of an attack object that has to be consulted is not found", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("orphaned"), target("infantry")))).toBeUndefined();
        // the machine gun cannot damage a tank, so the orphan has to be consulted
        expect(handler.plan(attack(attacker("half-orphan"), target("tank")))).toBeUndefined();
      });

      it("does not fall back to a later attack past one that is missing", () => {
        const { handler, loaded } = createWorld();
        // the machine gun could damage an infantry, but the attack listed before it cannot be loaded or defined
        expect(handler.plan(attack(attacker("ghost-then-armed"), target("infantry")))).toBeUndefined();
        expect(handler.plan(attack(attacker("orphan-then-armed"), target("infantry")))).toBeUndefined();
        expect(loaded.map((id) => id.id)).toEqual(["nope", "orphan"]);
      });

      it("does not need an attack that does not have to be consulted", () => {
        const { handler, loaded } = createWorld();
        // the machine gun is used on a recon, so the orphan is never even loaded
        expect(handler.plan(attack(attacker("half-orphan"), target("recon")))).toBeDefined();
        expect(loaded.map((id) => id.id)).toEqual(["mg"]);
      });
    });

    describe("range", () => {
      it("is false when the target is farther away than the attack reaches", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("infantry"), target("infantry", { x: 2 })))).toBeUndefined();
      });

      it("measures the distance along the grid, not in a straight line", () => {
        const { handler } = createWorld();
        const diagonal = target("infantry", { x: 1, y: 1 }); // 2 squares away
        expect(handler.plan(attack(attacker("infantry"), diagonal))).toBeUndefined();
      });

      it("is false when the target is closer than the attack's minimum range", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("artillery"), target("infantry", { x: 1 })))).toBeUndefined();
      });

      it.each([2, 3])("is true when the target is exactly %i away from a 2-3 range attack", (distance) => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("artillery"), target("infantry", { x: distance })))).toBeDefined();
      });

      it("is false when the target is beyond the maximum range", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("artillery"), target("infantry", { x: 4 })))).toBeUndefined();
      });

      // an artillery (range 2-3) standing at (5, 5), so the target can be on any side of it
      it.each([
        { where: "2 to the right", x: 7, y: 5, reachable: true },
        { where: "2 to the left", x: 3, y: 5, reachable: true },
        { where: "2 above", x: 5, y: 3, reachable: true },
        { where: "2 below", x: 5, y: 7, reachable: true },
        { where: "1 diagonal step away (2 along the grid)", x: 4, y: 4, reachable: true },
        { where: "2 across and 1 up (3 along the grid)", x: 3, y: 4, reachable: true },
        { where: "1 across and 2 down (3 along the grid)", x: 6, y: 7, reachable: true },
        { where: "2 across and 2 down (4 along the grid)", x: 7, y: 7, reachable: false },
        { where: "3 across and 1 up (4 along the grid)", x: 2, y: 4, reachable: false },
        { where: "1 to the left (inside the minimum range)", x: 4, y: 5, reachable: false },
        { where: "1 above (inside the minimum range)", x: 5, y: 4, reachable: false },
        { where: "on the same square", x: 5, y: 5, reachable: false },
      ])("an attack of range 2-3 from (5, 5) reaches a target $where: $reachable", ({ x, y, reachable }) => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("artillery", { x: 5, y: 5 }), target("infantry", { x, y }))) !== undefined).toBe(reachable);
      });

      it("is true when the primary attack is too close to fire but the secondary reaches", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("mixed"), target("infantry", { x: 1 })))).toBeDefined();
      });
    });

    describe("an indirect attack, which reaches beyond 1", () => {
      it("is false once the unit has moved this turn", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack({ ...attacker("artillery"), moved: true }, target("infantry", { x: 2 })))).toBeUndefined();
      });

      it("is true for a unit that has not moved", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("artillery"), target("infantry", { x: 2 })))?.attack.identifier.id).toBe("gun");
      });

      it("does not keep a direct attack from firing after the unit has moved", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack({ ...attacker("tank"), moved: true }, target("infantry", { x: 1 })))?.attack.identifier.id).toBe("mg");
        expect(handler.plan(attack({ ...attacker("mixed"), moved: true }, target("infantry", { x: 1 })))?.attack.identifier.id).toBe("mg");
      });

      it("is false, after the unit has moved, for a target only its indirect attack reaches", () => {
        const { handler } = createWorld();
        expect(handler.plan(attack(attacker("mixed"), target("infantry", { x: 2 })))?.attack.identifier.id).toBe("gun");
        expect(handler.plan(attack({ ...attacker("mixed"), moved: true }, target("infantry", { x: 2 })))).toBeUndefined();
      });
    });

    describe("damage", () => {
      const damageOf = (world: ReturnType<typeof createWorld>, from: UnitObject, to: UnitObject) => world.handler.plan(attack(from, to))?.damage;

      it("is the whole damage of the attack from an attacker at full health, on a square of no defense", () => {
        expect(damageOf(createWorld({}, [], [], [terrainAt("road")]), attacker("tank"), target("recon"))).toBe(85);
        expect(damageOf(createWorld(), attacker("tank"), target("recon"))).toBe(85);
      });

      it.each([[100, 85], [90, 76], [50, 42], [33, 28], [12, 10], [1, 0]])("is scaled by the attacker's health of %i, and rounded down: %i", (health, damage) => {
        expect(damageOf(createWorld(), attacker("tank", { health }), target("recon"))).toBe(damage);
      });

      it.each([
        ["plain", 100, 76],
        ["woods", 100, 68],
        ["mountain", 100, 51],
        ["mountain", 50, 68],
        ["mountain", 1, 84],
        ["woods", 30, 79],
      ])("is less a tenth for each star of defense of the %s under the target, scaled by the target's health of %i: %i", (name, health, damage) => {
        expect(damageOf(createWorld({}, [], [], [terrainAt(name)]), attacker("tank"), target("recon", { health }))).toBe(damage);
      });

      it.each([["city", 70, 67], ["headquarters", 100, 51]])("is less the defense of the %s under the target, of %i health: %i", (name, health, damage) => {
        expect(damageOf(createWorld({}, [], [], [outpostAt(name)]), attacker("tank"), target("recon", { health }))).toBe(damage);
      });

      it.each([["mountain", terrainAt("mountain")], ["headquarters", outpostAt("headquarters")]])("is the whole damage of the attack on a target that ignores defense, even on the %s", (_name, square) => {
        expect(damageOf(createWorld({}, [], [], [square]), attacker("tank"), target("copter"))).toBe(65);
      });

      it("is scaled by the attacker's health and cut by the target's defense together", () => {
        expect(damageOf(createWorld({}, [], [], [terrainAt("mountain")]), attacker("tank", { health: 50 }), target("recon"))).toBe(25);
      });

      it("only counts the square under the target, of the map of the game or of an outpost of the game", () => {
        const squares = [terrainAt("mountain", 0), terrainAt("mountain", 1, "m2"), outpostAt("headquarters", 1, "g2")];
        expect(damageOf(createWorld({}, [], [], squares), attacker("tank"), target("recon"))).toBe(85);
      });

      it("is the damage the target takes", () => {
        const world = createWorld({}, [], [], [terrainAt("mountain")]);
        expect(executePlan(world.handler, world.handler.plan(attack(attacker("tank"), target("recon")))!).target.health).toBe(49);
      });

      it("can be nothing, from an attacker with too little health, and the attack is still made", () => {
        const world = createWorld();
        const result = executePlan(world.handler, world.handler.plan(attack(attacker("tank", { health: 1 }), target("recon")))!);
        expect(result).toMatchObject({ unit: { acted: true }, target: { health: 100 }, attack: { ammo: 8 } });
      });
    });

    describe("ammo", () => {
      it("is false when the only attack that can damage the target has no ammo left", () => {
        const { handler } = createWorld({ gun: 0 });
        expect(handler.plan(attack(attacker("artillery"), target("infantry", { x: 2 })))).toBeUndefined();
      });

      it("cannot fire an attack with no rounds left, whatever its capacity", () => {
        const { handler } = createWorld(); // "empty" has an ammoMax of 0 and no rounds
        expect(handler.plan(attack(attacker("empty"), target("infantry")))).toBeUndefined();
      });

      it("is true with one round left", () => {
        const { handler } = createWorld({ gun: 1 });
        expect(handler.plan(attack(attacker("artillery"), target("infantry", { x: 2 })))).toBeDefined();
      });

      it("needs a round even for an attack with the most rounds there are: 99 is not unlimited", () => {
        const { handler } = createWorld({ rifle: 0 });
        expect(handler.plan(attack(attacker("infantry"), target("infantry")))).toBeUndefined();
      });

      it("is true when the primary attack is out of ammo but the secondary can still damage the target", () => {
        const { handler } = createWorld({ cannon: 0 });
        expect(handler.plan(attack(attacker("tank"), target("recon")))).toBeDefined();
      });
    });

    describe("lookups", () => {
      it("loads the unit's attack objects through the attack service in order, in the action's game", () => {
        const { handler, loaded } = createWorld();
        handler.plan(attack(attacker("tank"), target("infantry")));
        expect(loaded).toEqual([
          { id: "cannon", gameId: "g1", unitId: "attacker" },
          { id: "mg", gameId: "g1", unitId: "attacker" },
        ]);
      });

      it("stops loading once an attack is usable", () => {
        const { handler, loaded, requested } = createWorld();
        handler.plan(attack(attacker("tank"), target("recon")));
        expect(loaded.map((id) => id.id)).toEqual(["cannon"]);
        expect(requested).toEqual([attackKey("tank1"), attackKey("tank1"), unitKey("recon")]); // to choose the cannon, then to work out its damage, then whether the target ignores defense
      });

      it("looks up each attack object's definition through the definition service, then the definition of the attack it uses again, and the target's", () => {
        const { handler, requested } = createWorld();
        handler.plan(attack(attacker("tank"), target("infantry")));
        expect(requested).toEqual([attackKey("tank1"), attackKey("tank2"), attackKey("tank2"), unitKey("infantry")]);
      });

      it("loads nothing when the units cannot fight at all", () => {
        const { handler, loaded } = createWorld();
        handler.plan(attack(attacker("tank", { playerId: "p2" }), target("recon")));
        expect(loaded).toEqual([]);
      });
    });

    it("changes nothing and saves nothing", () => {
      const { handler, saves } = createWorld();
      const actionInput = attack(attacker("tank"), target("recon"));
      const before = structuredClone(actionInput);
      handler.plan(actionInput);
      expect(actionInput).toEqual(before);
      expect(saves).toEqual([]);
    });
  });

  describe("preview", () => {
    it("gives the result of the attack: the attacker as acted, the target with the damage taken, and the attack with a round spent", () => {
      const { handler } = createWorld();
      expect(handler.preview(handler.plan(attack(attacker("tank"), target("recon")))!)).toMatchObject({
        unit: { identifier: { id: "attacker" }, acted: true },
        target: { identifier: { id: "target" }, health: 15 },
        attack: { identifier: { id: "cannon" }, ammo: 8 },
      });
    });

    it.each([
      ["a cannon with ammo", {}, () => attack(attacker("tank"), target("recon"))],
      ["a rifle with 99 rounds", {}, () => attack(attacker("infantry"), target("infantry"))],
      ["a secondary attack, the primary having no ammo", { cannon: 0 }, () => attack(attacker("tank"), target("recon"))],
      ["the attack that reaches a distant target", {}, () => attack(attacker("mixed"), target("infantry", { x: 2 }))],
      ["the attack that reaches a close target", {}, () => attack(attacker("mixed"), target("infantry", { x: 1 }))],
      ["an entry that does 1 damage", {}, () => attack(attacker("pinprick"), target("infantry"))],
      ["a target with little health left", {}, () => attack(attacker("tank"), target("recon", { health: 30 }))],
      ["a target that counterattacks", {}, () => attack(attacker("tank"), target("tank", { attack: loadouts.tank }))],
      ["a counterattack that destroys the attacker", {}, () => attack(attacker("tank", { health: 10 }), target("tank", { attack: loadouts.tank }))],
    ])("gives the result that execute commits, for %s", (_name, ammo, build) => {
      const { handler } = createWorld(ammo);
      expect(handler.preview(handler.plan(build())!)).toEqual(executePlan(createWorld(ammo).handler, createWorld(ammo).handler.plan(build())!));
    });

    it("saves nothing, neither the attack, the attacker nor the target, and spends no ammo", () => {
      const { handler, saved, savedUnits, saves, stored } = createWorld();
      handler.preview(handler.plan(attack(attacker("tank"), target("recon")))!);
      expect(saves).toEqual([]);
      expect(saved).toEqual([]);
      expect(savedUnits).toEqual([]);
      expect(stored.get("g1:attacker:cannon")?.ammo).toBe(9);
    });

    it("saves nothing even for an attack whose capacity is zero", () => {
      const { handler, saves } = createWorld({ empty: 1 });
      handler.preview(handler.plan(attack(attacker("empty"), target("infantry")))!);
      expect(saves).toEqual([]);
    });

    it("looks the attack up, as plan does", () => {
      const { handler, loaded } = createWorld();
      handler.preview(handler.plan(attack(attacker("tank"), target("recon")))!);
      expect(loaded.map((id) => id.id)).toEqual(["cannon"]);
    });

    it("gives the same result every time, since nothing is spent", () => {
      const { handler } = createWorld({ gun: 1 });
      const actionInput = attack(attacker("artillery"), target("infantry", { x: 2 }));
      const first = handler.preview(handler.plan(actionInput)!);
      expect(handler.preview(handler.plan(actionInput)!)).toEqual(first);
      expect(handler.plan(actionInput)).toBeDefined();
      expect(executePlan(handler, handler.plan(actionInput)!)).toEqual(first);
      expect(handler.plan(actionInput)).toBeUndefined();
    });

    it("does not change the action it was given", () => {
      const { handler } = createWorld();
      const actionInput = attack(attacker("tank"), target("recon"));
      const before = structuredClone(actionInput);
      handler.preview(handler.plan(actionInput)!);
      expect(actionInput).toEqual(before);
    });

    it("does not delete a target the damage takes to zero health", () => {
      const { handler, calls } = createWorld();
      handler.preview(handler.plan(attack(attacker("tank"), target("recon", { health: 30, attack: ["rifle"] })))!);
      expect(calls).toEqual([]);
    });

    it.each([
      ["the units belong to the same player", () => attack(attacker("infantry", { playerId: "p1" }), target("infantry", { playerId: "p1" }))],
      ["the attacker is not in the game", () => attack(attacker("infantry", { gameId: "g2" }), target("infantry"))],
      ["the target is out of range", () => attack(attacker("infantry"), target("infantry", { x: 5 }))],
      ["the attack has no ammo", () => attack(attacker("artillery"), target("infantry", { x: 2 }))],
      ["no attack has an entry for the target", () => attack(attacker("unarmed"), target("infantry"))],
      ["the attacker has already acted", () => attack({ ...attacker("infantry"), acted: true }, target("infantry"))],
      ["it is not the turn of the attacker's player", () => attackOnTurn(attacker("infantry"), target("infantry"), 1)],
    ])("gives nothing when %s", (_reason, build) => {
      const { handler, saves } = createWorld({ gun: 0 });
      const actionInput = build();
      expect(handler.plan(actionInput)).toBeUndefined();
      expect(saves).toEqual([]);
    });
  });

  describe("execute", () => {
    it("gives the result of the attack, with its name", () => {
      const { handler } = createWorld();
      expect(executePlan(handler, handler.plan(attack(attacker("tank"), target("recon")))!)).toMatchObject({ name: "attack", unit: { identifier: { id: "attacker" }, acted: true }, target: { identifier: { id: "target" }, health: 15 }, attack: { identifier: { id: "cannon" }, ammo: 8 } });
    });

    it("saves the target, with the damage taken off its health", () => {
      const { handler, savedUnits } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 100 })))!);
      const [saved] = savedTargets(savedUnits);
      expect(saved.identifier).toEqual({ id: "target", gameId: "g1" });
      expect(saved.health).toBe(15); // cannon: 85
    });

    it("leaves the rest of the target as it was", () => {
      const { handler, savedUnits } = createWorld();
      const victim = target("recon");
      executePlan(handler, handler.plan(attack(attacker("tank"), victim))!);
      expect(savedTargets(savedUnits)).toEqual([{ ...victim, health: 15 }]);
    });

    it("saves the attacker marked as acted, and otherwise as it was", () => {
      const { handler, savedUnits } = createWorld();
      const from = attacker("tank");
      executePlan(handler, handler.plan(attack(from, target("recon")))!);
      expect(savedUnits[0]).toEqual({ ...from, acted: true });
    });

    it("saves the attack it spent a round of, then the attacker, then the target", () => {
      const { handler, savedUnits, saves } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon")))!);
      expect(saves).toEqual(["attack", "unit", "unit"]);
      expect(savedUnits.map((unit) => unit.identifier.id)).toEqual(["attacker", "target"]);
    });

    it("saves the attack, then the attacker and the target, for an attack with 99 rounds too", () => {
      const { handler, saves, saved, savedUnits } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("infantry"), target("infantry")))!);
      expect(saves).toEqual(["attack", "unit", "unit"]);
      expect(saved.map((object) => [object.identifier.id, object.ammo])).toEqual([["rifle", 98]]);
      expect(savedTargets(savedUnits).map((unit) => unit.health)).toEqual([45]);
    });

    it("does not delete the units a target that has health left holds", () => {
      const { handler, deletedUnits, deletedTransports } = createWorld({}, [unit("rider", "infantry")], [transportOf("target", ["rider"])]);
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 90, transportId: "transport-1" })))!);
      expect(deletedUnits).toEqual([]);
      expect(deletedTransports).toEqual([]);
    });

    it("does not delete a target that has health left, its move, its attacks, or its capture", () => {
      const { handler, deletes, deletedUnits, deletedMoves, deletedAttacks, deletedCaptures } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 86, attack: ["rifle"], captureId: "capture-1" })))!);
      expect(deletes).toEqual([]);
      expect(deletedUnits).toEqual([]);
      expect(deletedMoves).toEqual([]);
      expect(deletedAttacks).toEqual([]);
      expect(deletedCaptures).toEqual([]);
    });

    it.each([1, 30, 84, 85, 86, 100, 500])("saves or deletes a target of %i health according to the health the damage leaves it", (health) => {
      const { handler, savedUnits, deletedUnits } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health })))!);
      const left = Math.max(0, health - 85);
      if (left <= 0) {
        expect(deletedUnits).toEqual([{ id: "target", gameId: "g1" }]);
        expect(savedTargets(savedUnits)).toEqual([]);
      } else {
        expect(savedTargets(savedUnits).map((unit) => unit.health)).toEqual([left]);
        expect(deletedUnits).toEqual([]);
      }
    });

    describe("a target the damage takes to zero health or below", () => {
      it("is deleted, by its identifier, and not saved", () => {
        const { handler, savedUnits, deletedUnits } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30 })))!);
        expect(deletedUnits).toEqual([{ id: "target", gameId: "g1" }]);
        expect(savedTargets(savedUnits)).toEqual([]);
      });

      it("is deleted when the damage just equals its health, with its attacks", () => {
        const { handler, savedUnits, deletedUnits, deletedAttacks } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 85, attack: ["rifle"] })))!);
        expect(deletedUnits).toEqual([{ id: "target", gameId: "g1" }]);
        expect(deletedAttacks).toEqual([{ id: "rifle", gameId: "g1", unitId: "target" }]);
        expect(savedTargets(savedUnits)).toEqual([]);
      });

      it("is deleted when the damage is one more than its health", () => {
        const { handler, deletedUnits } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 84 })))!);
        expect(deletedUnits).toHaveLength(1);
      });

      it("is deleted after the round the attack spent and the attacker are saved", () => {
        const { handler, calls } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30 })))!);
        expect(calls).toEqual(["save attack", "save unit", "delete unit", "delete move"]);
      });

      it("is deleted after the attack and the attacker are saved, for an attack with 99 rounds too", () => {
        const { handler, calls } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("infantry"), target("infantry", { health: 50 })))!);
        expect(calls).toEqual(["save attack", "save unit", "delete unit", "delete move"]);
      });

      it("takes its move with it, by the id it holds, after the unit", () => {
        const { handler, deletedMoves } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30 })))!);
        expect(deletedMoves).toEqual([{ id: "walk", gameId: "g1", unitId: "target" }]);
      });

      it("takes its attacks with it, in the order it lists them, after the unit and its move", () => {
        const { handler, deletedAttacks, calls } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, attack: ["rifle", "gun"] })))!);
        expect(deletedAttacks).toEqual([
          { id: "rifle", gameId: "g1", unitId: "target" },
          { id: "gun", gameId: "g1", unitId: "target" },
        ]);
        expect(calls).toEqual(["save attack", "save unit", "delete unit", "delete move", "delete attack", "delete attack"]);
      });

      it("takes only its own attacks, not the attacker's", () => {
        const { handler, deletedAttacks, stored } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, attack: ["rifle"] })))!);
        expect(deletedAttacks.map((id) => id.unitId)).toEqual(["target"]);
        expect(stored.has("g1:attacker:cannon")).toBe(true);
        expect(stored.has("g1:attacker:mg")).toBe(true);
      });

      it("takes no attacks when it has none", () => {
        const { handler, deletedAttacks } = createWorld();
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, attack: [] })))!);
        expect(deletedAttacks).toEqual([]);
      });

      it("takes its transport with it, by the id it holds, after its attacks", () => {
        const { handler, deletedTransports, calls } = createWorld({}, [], [transportOf("target")]);
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, attack: ["rifle"], transportId: "transport-1" })))!);
        expect(deletedTransports).toEqual([{ id: "transport-1", gameId: "g1", unitId: "target" }]);
        expect(calls).toEqual(["save attack", "save unit", "delete unit", "delete move", "delete attack", "delete transport"]);
      });

      it("takes its supply with it, by the id it holds, after its capture and before its transport", () => {
        const { handler, deletedSupplies, calls } = createWorld({}, [], [transportOf("target")]);
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, transportId: "transport-1", captureId: "capture-1", supplyId: "supply-1" })))!);
        expect(deletedSupplies).toEqual([{ id: "supply-1", gameId: "g1", unitId: "target" }]);
        expect(calls).toEqual(["save attack", "save unit", "delete unit", "delete move", "delete capture", "delete supply", "delete transport"]);
      });

      it("takes its capture with it, by the id it holds, after its attacks and before its transport", () => {
        const { handler, deletedCaptures, calls } = createWorld({}, [], [transportOf("target")]);
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, attack: ["rifle"], transportId: "transport-1", captureId: "capture-1" })))!);
        expect(deletedCaptures).toEqual([{ id: "capture-1", gameId: "g1", unitId: "target" }]);
        expect(calls).toEqual(["save attack", "save unit", "delete unit", "delete move", "delete attack", "delete capture", "delete transport"]);
      });

      it("takes the units its transport holds with it, each with its move and attacks, after its transport", () => {
        const { handler, deletedUnits, deletedAttacks, calls } = createWorld({}, [unit("rider", "infantry", { attack: ["rifle"] })], [transportOf("target", ["rider"])]);
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, transportId: "transport-1" })))!);
        expect(deletedUnits).toEqual([{ id: "target", gameId: "g1" }, { id: "rider", gameId: "g1" }]);
        expect(deletedAttacks).toEqual([{ id: "rifle", gameId: "g1", unitId: "rider" }]);
        expect(calls).toEqual(["save attack", "save unit", "delete unit", "delete move", "delete transport", "delete unit", "delete move", "delete attack"]);
      });

      it("takes the units held by a transporter it holds, in turn, with that transporter's transport", () => {
        const { handler, deletedUnits, deletedTransports } = createWorld(
          {},
          [unit("apc", "apc", { transportId: "transport-1" }), unit("rider", "infantry")],
          [transportOf("target", ["apc"]), transportOf("apc", ["rider"])],
        );
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, transportId: "transport-1" })))!);
        expect(deletedUnits.map(({ id }) => id)).toEqual(["target", "apc", "rider"]);
        expect(deletedTransports.map(({ unitId }) => unitId)).toEqual(["target", "apc"]);
      });

      it("takes only the units of its game, and skips a held id that no unit has", () => {
        const { handler, deletedUnits } = createWorld({}, [unit("rider", "infantry", { gameId: "g2" })], [transportOf("target", ["rider", "ghost"])]);
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, transportId: "transport-1" })))!);
        expect(deletedUnits).toEqual([{ id: "target", gameId: "g1" }]);
      });

      it("takes no units when its transport is not held", () => {
        const { handler, deletedUnits } = createWorld({}, [unit("rider", "infantry")]);
        executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30, transportId: "transport-1" })))!);
        expect(deletedUnits).toEqual([{ id: "target", gameId: "g1" }]);
      });
    });

    it("saves the attack object that was used with one round fewer", () => {
      const { handler, saved, stored } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon")))!);
      expect(saved).toEqual([{ identifier: { id: "cannon", gameId: "g1", unitId: "attacker" }, definition: attackKey("tank1"), ammo: 8 }]);
      expect(stored.get("g1:attacker:cannon")?.ammo).toBe(8);
    });

    it("subtracts from the target's current health", () => {
      const { handler, savedUnits } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 90 })))!);
      expect(savedTargets(savedUnits)[0].health).toBe(5);
    });

    it("spends ammo only on the attack that was used", () => {
      const { handler, saved } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon")))!);
      expect(saved.map((object) => object.identifier.id)).toEqual(["cannon"]);
    });

    it("takes 1 off the health for an entry that does 1 damage", () => {
      const { handler, savedUnits } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("pinprick"), target("infantry", { health: 100 })))!);
      expect(savedTargets(savedUnits)[0].health).toBe(99);
    });

    it("spends a round whatever the capacity, even a capacity of zero", () => {
      const { handler, saved, savedUnits } = createWorld({ empty: 1 }); // a round is stored although the capacity is 0
      executePlan(handler, handler.plan(attack(attacker("empty"), target("infantry")))!);
      expect(savedTargets(savedUnits)[0].health).toBe(70);
      expect(saved.map((object) => [object.identifier.id, object.ammo])).toEqual([["empty", 0]]);
    });

    it("spends a round of an attack with 99 rounds, like any other", () => {
      const { handler, saved, savedUnits } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("infantry"), target("infantry")))!);
      expect(savedTargets(savedUnits)[0].health).toBe(45);
      expect(saved.map((object) => [object.identifier.id, object.ammo])).toEqual([["rifle", 98]]);
    });

    it("falls back to the secondary attack when the primary has no ammo, and spends a round of the secondary", () => {
      const { handler, saved, savedUnits } = createWorld({ cannon: 0 });
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon")))!);
      expect(savedTargets(savedUnits)[0].health).toBe(60); // machine gun: 40
      expect(saved.map((object) => [object.identifier.id, object.ammo])).toEqual([["mg", 98]]);
    });

    it("uses the attack that reaches the target: the primary at its range, the secondary when it is too close", () => {
      const far = createWorld();
      executePlan(far.handler, far.handler.plan(attack(attacker("mixed"), target("infantry", { x: 2 })))!);
      expect(savedTargets(far.savedUnits)[0].health).toBe(10); // artillery: 90
      expect(far.saved.map((object) => [object.identifier.id, object.ammo])).toEqual([["gun", 8]]);

      const near = createWorld();
      executePlan(near.handler, near.handler.plan(attack(attacker("mixed"), target("infantry", { x: 1 })))!);
      expect(savedTargets(near.savedUnits)[0].health).toBe(25); // machine gun: 75
      expect(near.saved.map((object) => [object.identifier.id, object.ammo])).toEqual([["mg", 98]]);
    });

    it("does damage with the attack after one whose entry does no damage", () => {
      const { handler, savedUnits } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("harmless-then-armed"), target("infantry")))!);
      expect(savedTargets(savedUnits)[0].health).toBe(25); // the toy's 0 is skipped; machine gun: 75
    });

    it("cannot attack with the attacker again once it has acted", () => {
      const { handler, savedUnits } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), target("recon")))!);
      expect(handler.plan(attack(savedUnits[0], target("recon")))).toBeUndefined();
    });

    it("takes the whole damage of the attack that reaches the target off its health, even when it is more than the target's health", () => {
      const { handler } = createWorld();
      expect(executePlan(handler, handler.plan(attack(attacker("tank"), target("recon", { health: 30 })))!).target.health).toBe(-55); // cannon: 85
      expect(executePlan(handler, handler.plan(attack(attacker("mixed"), target("infantry", { x: 1 })))!).target.health).toBe(25); // machine gun: 75
    });

    it.each([
      ["the primary attack, when it reaches the target", {}, () => attack(attacker("mixed"), target("infantry", { x: 2 })), "gun"],
      ["the secondary attack, when the primary cannot reach", {}, () => attack(attacker("mixed"), target("infantry", { x: 1 })), "mg"],
      ["the secondary attack, when the primary has no ammo", { cannon: 0 }, () => attack(attacker("tank"), target("recon")), "mg"],
      ["the attack after one that does no damage", {}, () => attack(attacker("harmless-then-armed"), target("infantry")), "mg"],
    ])("gives the id of %s", (_name, ammo, build, attackId) => {
      expect(createWorld(ammo).handler.preview(createWorld(ammo).handler.plan(build())!).attack.identifier.id).toBe(attackId);
      expect(executePlan(createWorld(ammo).handler, createWorld(ammo).handler.plan(build())!).attack.identifier.id).toBe(attackId);
    });

    it("uses up the ammo for the next attack: the spent round is seen when the attack is loaded again", () => {
      const { handler } = createWorld({ gun: 1 });
      const actionInput = attack(attacker("artillery"), target("infantry", { x: 2 }));
      expect(handler.plan(actionInput)).toBeDefined();
      executePlan(handler, handler.plan(actionInput)!);
      expect(handler.plan(actionInput)).toBeUndefined();
    });

    it("does not change the action it was given or the attack object it loaded", () => {
      const { handler, stored } = createWorld();
      const actionInput = attack(attacker("tank"), target("recon"));
      const before = structuredClone(actionInput);
      const cannonBefore = stored.get("g1:attacker:cannon");
      const cannonAmmoBefore = cannonBefore?.ammo;
      executePlan(handler, handler.plan(actionInput)!);
      expect(actionInput).toEqual(before);
      expect(cannonBefore?.ammo).toBe(cannonAmmoBefore);
    });

    it.each([
      ["the units belong to the same player", () => attack(attacker("infantry", { playerId: "p1" }), target("infantry", { playerId: "p1" }))],
      ["the attacker is not in the game", () => attack(attacker("infantry", { gameId: "g2" }), target("infantry"))],
      ["the target is out of range", () => attack(attacker("infantry"), target("infantry", { x: 5 }))],
      ["the attack has no ammo", () => attack(attacker("artillery"), target("infantry", { x: 2 }))],
      ["no attack has an entry for the target", () => attack(attacker("unarmed"), target("infantry"))],
      ["the attacker has already acted", () => attack({ ...attacker("infantry"), acted: true }, target("infantry"))],
      ["it is not the turn of the attacker's player", () => attackOnTurn(attacker("infantry"), target("infantry"), 1)],
    ])("gives nothing and saves and deletes nothing when %s", (_reason, build) => {
      const { handler, calls } = createWorld({ gun: 0 });
      const actionInput = build();
      expect(handler.plan(actionInput)).toBeUndefined();
      expect(calls).toEqual([]);
    });
  });

  describe("counterattack", () => {
    /** A tank next to the attacking tank, armed as a tank is: the cannon does 55 to the attacker, and the attacker's cannon does 55 to it. */
    const enemyTank = (options: UnitOptions = {}) => target("tank", { attack: loadouts.tank, ...options });

    it("is made by a target that survives a direct attack, with the first of its attacks that can damage the attacker, reaches it and has a round left", () => {
      const { handler } = createWorld();
      expect(handler.plan(attack(attacker("tank"), enemyTank()))).toMatchObject({
        damage: 55,
        counterAttack: { identifier: { id: "cannon", gameId: "g1", unitId: "target" }, ammo: 9 },
        counterDamage: 24, // the cannon's 55, scaled by the 45 health the target has left
      });
    });

    it("is not made by a target that has no attack that can damage the attacker", () => {
      const { handler } = createWorld();
      expect(handler.plan(attack(attacker("tank"), target("recon")))).toMatchObject({ counterAttack: undefined, counterDamage: 0 });
      expect(handler.plan(attack(attacker("infantry"), target("infantry", { attack: ["cannon"] })))).toMatchObject({ counterAttack: undefined, counterDamage: 0 });
    });

    it("is less a tenth for each star of defense of the square under the attacker, scaled by the attacker's health", () => {
      const { handler } = createWorld({}, [], [], [terrainAt("woods", 0)]);
      expect(handler.plan(attack(attacker("tank"), enemyTank()))).toMatchObject({ damage: 55, counterDamage: 19 });
      expect(createWorld({}, [], [], [outpostAt("city", 0)]).handler.plan(attack(attacker("tank", { health: 50 }), enemyTank()))).toMatchObject({ damage: 27, counterDamage: 34 });
    });

    it("is not less any defense of the square under an attacker that ignores defense", () => {
      const { handler } = createWorld({}, [], [], [terrainAt("woods", 0)]);
      expect(handler.plan(attack(attacker("copter", { attack: loadouts.tank }), enemyTank()))).toMatchObject({ damage: 55, counterDamage: 29 });
    });

    it("skips an attack of the target that cannot damage the attacker, and uses the next", () => {
      const { handler } = createWorld();
      expect(handler.plan(attack(attacker("infantry"), target("infantry", { attack: loadouts.tank })))).toMatchObject({
        damage: 55,
        counterAttack: { identifier: { id: "mg", unitId: "target" } },
        counterDamage: 33, // the machine gun's 75, scaled by the 45 health the target has left
      });
    });

    it("skips an attack of the target that has no round left, and uses the next", () => {
      const { handler } = createWorld({ cannon: 0 });
      expect(handler.plan(attack(attacker("recon", { attack: loadouts.tank }), target("recon", { attack: loadouts.tank })))).toMatchObject({
        attack: { identifier: { id: "mg", unitId: "attacker" } },
        damage: 40,
        counterAttack: { identifier: { id: "mg", unitId: "target" } },
        counterDamage: 24, // the machine gun's 40, scaled by the 60 health the target has left
      });
    });

    it("is not made with an attack that has no round left", () => {
      const { handler } = createWorld({ mg: 0 });
      expect(handler.plan(attack(attacker("infantry"), target("infantry", { attack: ["mg"] })))).toMatchObject({ damage: 55, counterAttack: undefined, counterDamage: 0 });
    });

    it("is not made with an attack that cannot reach the attacker, such as an indirect attack next to it", () => {
      const { handler } = createWorld();
      expect(handler.plan(attack(attacker("infantry"), target("infantry", { attack: ["gun"] })))).toMatchObject({ damage: 55, counterAttack: undefined, counterDamage: 0 });
    });

    it("is not made against an indirect attack, which reaches beyond 1, even by a target whose attack reaches the attacker", () => {
      const { handler } = createWorld();
      const plan = handler.plan(attack(attacker("tank", { attack: ["gun"] }), target("tank", { attack: ["gun"], x: 2 })));
      expect(plan).toMatchObject({ attack: { identifier: { id: "gun" } }, damage: 70, counterAttack: undefined, counterDamage: 0 });
    });

    it("is not made by a target the attack destroys, whose attacks are loaded only to stage their deletion with it", () => {
      const { handler, loaded } = createWorld();
      expect(handler.plan(attack(attacker("tank"), enemyTank({ health: 55 })))).toMatchObject({ damage: 55, counterAttack: undefined, counterDamage: 0 });
      expect(loaded.map(({ unitId, id }) => `${unitId}:${id}`)).toEqual(["attacker:cannon", "target:cannon", "target:mg"]); // the target's for the loss of units, which plans on what the attack changes
    });

    it("is not made with an attack past one of the target that does not exist", () => {
      const { handler } = createWorld();
      expect(handler.plan(attack(attacker("infantry"), target("infantry", { attack: ["nope", "mg"] })))).toMatchObject({ damage: 55, counterAttack: undefined, counterDamage: 0 });
    });

    it("is made whether or not the target has moved or acted", () => {
      const { handler } = createWorld();
      expect(handler.plan(attack(attacker("tank"), { ...enemyTank(), moved: true, acted: true }))).toMatchObject({ counterAttack: { identifier: { id: "cannon" } }, counterDamage: 24 });
    });

    it("can do no damage, from a target with too little health left, and is still made", () => {
      const world = createWorld();
      const result = executePlan(world.handler, world.handler.plan(attack(attacker("tank"), enemyTank({ health: 56 })))!);
      expect(result).toMatchObject({ unit: { health: 100 }, target: { health: 1 }, counterAttack: { identifier: { id: "cannon" }, ammo: 8 } });
    });

    it("is previewed: the attacker with the damage taken, and the attack of the target with a round spent, saving nothing", () => {
      const { handler, saves } = createWorld();
      expect(handler.preview(handler.plan(attack(attacker("tank"), enemyTank()))!)).toMatchObject({
        unit: { identifier: { id: "attacker" }, acted: true, health: 76 },
        target: { identifier: { id: "target" }, health: 45 },
        attack: { identifier: { id: "cannon", unitId: "attacker" }, ammo: 8 },
        counterAttack: { identifier: { id: "cannon", unitId: "target" }, ammo: 8 },
      });
      expect(saves).toEqual([]);
    });

    it("saves the attack and the attacker, then the attack of the target with a round spent, then the target", () => {
      const { handler, calls, saved, savedUnits, stored } = createWorld();
      executePlan(handler, handler.plan(attack(attacker("tank"), enemyTank()))!);
      expect(calls).toEqual(["save attack", "save unit", "save attack", "save unit"]);
      expect(saved.map(({ identifier, ammo }) => [identifier.unitId, identifier.id, ammo])).toEqual([["attacker", "cannon", 8], ["target", "cannon", 8]]);
      expect(savedUnits.map(({ identifier, health }) => [identifier.id, health])).toEqual([["attacker", 76], ["target", 45]]);
      expect(stored.get("g1:target:cannon")?.ammo).toBe(8);
    });

    describe("an attacker the counterattack takes to zero health or below", () => {
      it("is deleted, with its move and its attacks, instead of being saved with the round it spent", () => {
        const { handler, calls, deletedUnits, deletedAttacks, saved, savedUnits } = createWorld();
        const result = executePlan(handler, handler.plan(attack(attacker("tank", { health: 10 }), enemyTank()))!);
        expect(result).toMatchObject({ unit: { health: -42 }, target: { health: 95 } }); // the attack does 5, and the counterattack 52
        expect(calls).toEqual(["delete unit", "delete move", "delete attack", "delete attack", "save attack", "save unit"]);
        expect(deletedUnits).toEqual([{ id: "attacker", gameId: "g1" }]);
        expect(deletedAttacks).toEqual([
          { id: "cannon", gameId: "g1", unitId: "attacker" },
          { id: "mg", gameId: "g1", unitId: "attacker" },
        ]);
        expect(saved.map(({ identifier }) => identifier.unitId)).toEqual(["target"]);
        expect(savedUnits.map(({ identifier }) => identifier.id)).toEqual(["target"]);
      });

      it("takes the units its transport holds with it", () => {
        const { handler, deletedUnits, deletedTransports } = createWorld({}, [unit("rider", "infantry", { playerId: "p1" })], [transportOf("attacker", ["rider"])]);
        executePlan(handler, handler.plan(attack(attacker("tank", { health: 10, transportId: "transport-1" }), enemyTank()))!);
        expect(deletedUnits.map(({ id }) => id)).toEqual(["attacker", "rider"]);
        expect(deletedTransports.map(({ unitId }) => unitId)).toEqual(["attacker"]);
      });
    });
  });
});

describe("AttackActionHandlerImpl on a target in stealth", () => {
  const hiddenTank = () => target("tank", { x: 3, stealthId: "stealth-1" });

  it("refuses a target in stealth that none of the units of the attacker's player is next to, as they are saved", () => {
    const { handler } = createWorld({}, [attacker("artillery"), hiddenTank()]);

    expect(handler.plan(attack(attacker("artillery"), hiddenTank()))).toBeUndefined();
  });

  it("attacks a target in stealth that a unit of the attacker's player is next to, with a unit its stealth allows", () => {
    const ally = unit("ally", "infantry", { playerId: "p1", x: 2 });
    const { handler } = createWorld({}, [attacker("artillery"), ally, hiddenTank()]);

    expect(handler.plan(attack(attacker("artillery"), hiddenTank()))).toMatchObject({ target: hiddenTank() });
  });

  it("attacks a target in stealth that a unit of a teammate of the attacker's player is next to, since a team shares what it sees", () => {
    const teammate = unit("teammate", "infantry", { playerId: "p3", x: 2 });
    const { handler } = createWorld({}, [attacker("artillery"), teammate, hiddenTank()], [], [], teams);

    expect(handler.plan(attack(attacker("artillery"), hiddenTank()))).toMatchObject({ target: hiddenTank() });
  });

  it("refuses an attacker that the stealth of the target does not allow, even next to it", () => {
    const hiddenInfantry = target("infantry", { stealthId: "stealth-1" });

    expect(createWorld({}, [attacker("infantry"), hiddenInfantry]).handler.plan(attack(attacker("infantry"), hiddenInfantry))).toBeUndefined();
    expect(createWorld({}, [attacker("tank"), hiddenInfantry]).handler.plan(attack(attacker("tank"), hiddenInfantry))).toMatchObject({ target: hiddenInfantry });
  });

  it("is counterattacked in stealth only by a target that the stealth of the attacker allows", () => {
    const hiddenAttacker = (kind: string) => attacker(kind, { stealthId: "stealth-1" });
    const enemyInfantry = target("infantry", { attack: loadouts.infantry });
    const enemyTank = target("tank", { attack: loadouts.tank });

    expect(createWorld({}, [hiddenAttacker("infantry"), enemyInfantry]).handler.plan(attack(hiddenAttacker("infantry"), enemyInfantry))).toMatchObject({ counterAttack: undefined, counterDamage: 0 });
    expect(createWorld({}, [hiddenAttacker("tank"), enemyTank]).handler.plan(attack(hiddenAttacker("tank"), enemyTank))).toMatchObject({ counterDamage: 24 });
  });
});

describe("AttackActionHandlerImpl on the repo's config", () => {
  /** An attack handler on the definitions and objects of the repo's config, whose tank unit-1 of player-1 is at (3, 2), and whose player-2 has no units, with the object service it saves to. */
  const createRealWorld = () => {
    const objectService = new AWObjectServiceImpl(realAppConfig);
    return { handler: new AttackActionHandlerImpl(objectService, new AWDefinitionServiceImpl(realAppConfig)), objectService };
  };

  /** Adds the recon `id` of player-2 at (`x`, 2), beside the tank by default, with `health`, and no attacks to counterattack with. */
  const addRecon = (objectService: ObjectService, id: string, health: number, x = 4) => {
    const tank = objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!;
    objectService.save<UnitObject>(AppScope.Unit, { ...tank, identifier: { id, gameId: "game-1" }, definition: unitKey("recon"), playerId: "player-2", position: { x, y: 2 }, health, attackIds: [] });
  };

  /** The attack of the tank on the unit `targetId`, both as they are saved. */
  const realAttackOf = (objectService: ObjectService, targetId: string): AttackActionInput => ({
    name: ATTACK_ACTION,
    game: objectService.load<GameObject>(AppScope.Game, { id: "game-1" })!,
    unit: objectService.load<UnitObject>(AppScope.Unit, { id: "unit-1", gameId: "game-1" })!,
    target: objectService.load<UnitObject>(AppScope.Unit, { id: targetId, gameId: "game-1" })!,
  });

  it("defeats the player whose last unit it destroys, and ends the game with the win of the attacker's player, as part of the attack", () => {
    const { handler, objectService } = createRealWorld();
    addRecon(objectService, "recon-2", 30);

    const result = executePlan(handler, handler.plan(realAttackOf(objectService, "recon-2"))!);

    expect(result.loseUnits).toMatchObject({
      name: "lose-units",
      players: [{ identifier: { id: "player-2" }, defeated: true }],
      win: { definition: { name: "units" }, playerId: "player-1", reason: "lose-units" },
    });
    expect(result.endGame).toMatchObject({ name: "end-game", game: { winId: "win-1" }, win: { identifier: { id: "win-1" } } });
    expect(objectService.load<UnitObject>(AppScope.Unit, { id: "recon-2", gameId: "game-1" })).toBeUndefined();
    expect(objectService.load<PlayerObject>(AppScope.Player, { id: "player-2", gameId: "game-1" })).toMatchObject({ defeated: true });
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })?.winId).toBe("win-1");
  });

  it("plans the loss of units on what the attack changes, and saves neither until the attack is committed", () => {
    const { handler, objectService } = createRealWorld();
    addRecon(objectService, "recon-2", 30);

    const plan = handler.plan(realAttackOf(objectService, "recon-2"))!;

    expect(plan.loseUnits?.players.find(({ identifier }) => identifier.id === "player-2")).toMatchObject({ defeated: true });
    expect(plan.endGame?.win).toMatchObject({ playerId: "player-1" });
    expect(objectService.load<UnitObject>(AppScope.Unit, { id: "recon-2", gameId: "game-1" })).toBeDefined();
    expect(objectService.load<PlayerObject>(AppScope.Player, { id: "player-2", gameId: "game-1" })).toMatchObject({ defeated: false });
    expect(objectService.load<GameObject>(AppScope.Game, { id: "game-1" })?.winId).toBeUndefined();
  });

  it("defeats no one when the target survives, or its player has another unit left", () => {
    const survived = createRealWorld();
    addRecon(survived.objectService, "recon-2", 100);
    const backed = createRealWorld();
    addRecon(backed.objectService, "recon-2", 30);
    addRecon(backed.objectService, "recon-3", 100, 8);

    const backedPlan = backed.handler.plan(realAttackOf(backed.objectService, "recon-2"))!;

    expect(survived.handler.plan(realAttackOf(survived.objectService, "recon-2"))!.loseUnits).toBeUndefined();
    expect(backedPlan.damage).toBeGreaterThanOrEqual(30); // the recon is destroyed
    expect(backedPlan.loseUnits).toBeUndefined();
    expect(backedPlan.endGame).toBeUndefined();
  });
});
