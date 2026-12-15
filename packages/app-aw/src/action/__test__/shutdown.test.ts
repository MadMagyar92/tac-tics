import type { ObjectService } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { SHUTDOWN_ACTION, ShutdownActionHandlerImpl } from "../shutdown";
import { SAVE_ALL_ACTION } from "../sub/save-all";
import { executePlan } from "./execute";

/** A shutdown handler on an object service that records each time it writes every object, and refuses every other call. */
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
  return { handler: new ShutdownActionHandlerImpl(objectService), writes };
}

describe("SHUTDOWN_ACTION", () => {
  it("is the action named shutdown", () => {
    expect(SHUTDOWN_ACTION).toBe("shutdown");
  });
});

describe("ShutdownActionHandlerImpl", () => {
  it("carries out the action of its name", () => {
    expect(createWorld().handler.getName()).toBe(SHUTDOWN_ACTION);
  });

  it("plans and previews the shutdown with the save of all objects, its only sub-action, and writes nothing", () => {
    const { handler, writes } = createWorld();

    expect(handler.plan()).toEqual({ name: SHUTDOWN_ACTION, saveAll: { name: SAVE_ALL_ACTION } });
    expect(handler.preview()).toEqual({ name: SHUTDOWN_ACTION, saveAll: { name: SAVE_ALL_ACTION } });
    expect(writes).toEqual([]);
  });

  it("writes every object once when it is committed, which it always is", () => {
    const { handler, writes } = createWorld();

    expect(executePlan(handler, handler.plan())).toEqual({ name: SHUTDOWN_ACTION, saveAll: { name: SAVE_ALL_ACTION } });
    expect(writes).toEqual(["saveAll"]);
  });
});
