import type { ObjectService } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { executePlan } from "../../__test__/execute";
import { SAVE_ALL_ACTION, SaveAllActionHandlerImpl } from "../save-all";

/** A save-all handler on an object service that records each time it writes every object, and refuses every other call. */
function createWorld() {
  const writes: string[] = [];
  const unexpected = (what: string): never => {
    throw new Error(`unexpected ${what}`);
  };
  const objectService: ObjectService = {
    loadAll: () => unexpected("loadAll"),
    loadAllFromGame: () => unexpected("loadAllFromGame"),
    saveAll: () => {
      writes.push("saveAll");
    },
    saveAllForGame: () => unexpected("saveAllForGame"),
    save: () => unexpected("save"),
    load: () => unexpected("load"),
    delete: () => unexpected("delete"),
  };
  return { handler: new SaveAllActionHandlerImpl(objectService), writes };
}

describe("SAVE_ALL_ACTION", () => {
  it("is the action named save-all", () => {
    expect(SAVE_ALL_ACTION).toBe("save-all");
  });
});

describe("SaveAllActionHandlerImpl", () => {
  it("carries out the action of its name", () => {
    expect(createWorld().handler.getName()).toBe(SAVE_ALL_ACTION);
  });

  it("plans and previews the save by its name alone, and writes nothing", () => {
    const { handler, writes } = createWorld();

    expect(handler.plan()).toEqual({ name: SAVE_ALL_ACTION });
    expect(handler.preview()).toEqual({ name: SAVE_ALL_ACTION });
    expect(writes).toEqual([]);
  });

  it("writes every object once when it is committed, which it always is", () => {
    const { handler, writes } = createWorld();

    expect(executePlan(handler, handler.plan())).toEqual({ name: SAVE_ALL_ACTION });
    expect(writes).toEqual(["saveAll"]);
  });
});
