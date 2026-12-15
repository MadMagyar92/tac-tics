import type { BaseObject, Id, ObjectService } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { getKeyFromId } from "../common";
import { StagedObjectServiceImpl } from "../object";

type Unit = BaseObject<Id & { gameId: string }> & { health: number };

/** The unit `id` of the game `gameId`, with `health`. */
const unitOf = (id: string, health = 100, gameId = "game-1"): Unit => ({ identifier: { id, gameId }, definition: { scope: "unit", name: "tank" }, health });

/** An object service that holds `units` in memory, in order, and gives copies of them. */
function createObjectService(units: Unit[]): ObjectService {
  const held = new Map(units.map((unit) => [getKeyFromId(unit.identifier), unit]));
  const copyAll = (objects: Unit[]) => new Map(objects.map((object) => [object.identifier, structuredClone(object)])) as Map<any, any>;
  return {
    loadAll: () => copyAll([...held.values()]),
    loadAllFromGame: (_scope, gameId) => copyAll([...held.values()].filter(({ identifier }) => identifier.gameId === gameId)),
    saveAll: () => undefined,
    saveAllForGame: () => undefined,
    save: (_scope, object) => {
      held.set(getKeyFromId(object.identifier), structuredClone(object) as unknown as Unit);
      return object.identifier;
    },
    load: (_scope, identifier) => structuredClone(held.get(getKeyFromId(identifier))) as any,
    delete: (_scope, identifier) => {
      const object = held.get(getKeyFromId(identifier));
      held.delete(getKeyFromId(identifier));
      return object as any;
    },
  };
}

/** The units of a scope of a service, in the order it gives them. */
const unitsOf = (service: ObjectService) => [...service.loadAll<Unit>("unit").values()];

describe("StagedObjectServiceImpl", () => {
  it("loads the objects of the other service while nothing is saved or deleted", () => {
    const service = new StagedObjectServiceImpl(createObjectService([unitOf("unit-1"), unitOf("unit-2")]));

    expect(unitsOf(service)).toEqual([unitOf("unit-1"), unitOf("unit-2")]);
    expect(service.load<Unit>("unit", { id: "unit-2", gameId: "game-1" })).toEqual(unitOf("unit-2"));
  });

  it("lays a saved object over the one with its identifier, where the other service holds it, and adds a new one last", () => {
    const service = new StagedObjectServiceImpl(createObjectService([unitOf("unit-1"), unitOf("unit-2")]));

    service.save("unit", unitOf("unit-1", 40));
    service.save("unit", unitOf("unit-3"));

    expect(unitsOf(service)).toEqual([unitOf("unit-1", 40), unitOf("unit-2"), unitOf("unit-3")]);
    expect(service.load<Unit>("unit", { gameId: "game-1", id: "unit-1" })).toEqual(unitOf("unit-1", 40));
  });

  it("neither loads nor lists a deleted object, gives it back from the delete, and loads it again once it is saved again", () => {
    const service = new StagedObjectServiceImpl(createObjectService([unitOf("unit-1"), unitOf("unit-2")]));

    expect(service.delete<Unit>("unit", { id: "unit-1", gameId: "game-1" })).toEqual(unitOf("unit-1"));

    expect(unitsOf(service)).toEqual([unitOf("unit-2")]);
    expect(service.load<Unit>("unit", { id: "unit-1", gameId: "game-1" })).toBeUndefined();
    service.save("unit", unitOf("unit-1", 10));
    expect(service.load<Unit>("unit", { id: "unit-1", gameId: "game-1" })).toEqual(unitOf("unit-1", 10));
  });

  it("lists only the saved objects of the game it loads, with those of the other service", () => {
    const service = new StagedObjectServiceImpl(createObjectService([unitOf("unit-1"), unitOf("unit-1", 100, "game-2")]));

    service.save("unit", unitOf("unit-2", 100, "game-2"));
    service.save("unit", unitOf("unit-1", 20));

    expect([...service.loadAllFromGame<Unit>("unit", "game-1").values()]).toEqual([unitOf("unit-1", 20)]);
    expect([...service.loadAllFromGame<Unit>("unit", "game-2").values()]).toEqual([unitOf("unit-1", 100, "game-2"), unitOf("unit-2", 100, "game-2")]);
  });

  it("hands nothing saved or deleted to the other service", () => {
    const objectService = createObjectService([unitOf("unit-1"), unitOf("unit-2")]);
    const service = new StagedObjectServiceImpl(objectService);

    service.save("unit", unitOf("unit-1", 40));
    service.save("unit", unitOf("unit-3"));
    service.delete<Unit>("unit", { id: "unit-2", gameId: "game-1" });

    expect(unitsOf(objectService)).toEqual([unitOf("unit-1"), unitOf("unit-2")]);
  });

  it("gives copies, so changing an object it gave or saved changes nothing it holds", () => {
    const service = new StagedObjectServiceImpl(createObjectService([]));
    const unit = unitOf("unit-1");
    service.save("unit", unit);

    unit.health = 0;
    service.load<Unit>("unit", unit.identifier)!.health = 0;
    unitsOf(service)[0].health = 0;

    expect(service.load<Unit>("unit", unit.identifier)).toEqual(unitOf("unit-1"));
  });

  it("refuses to write its objects to their object files", () => {
    const service = new StagedObjectServiceImpl(createObjectService([]));

    expect(() => service.saveAll()).toThrow("cannot be saved to their object files");
    expect(() => service.saveAllForGame("game-1")).toThrow("cannot be saved to their object files");
  });
});
