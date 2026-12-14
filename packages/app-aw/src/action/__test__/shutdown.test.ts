import { describe, expect, it } from "vitest";
import { SHUTDOWN_ACTION, ShutdownActionHandler } from "../shutdown";
import { executePlan } from "./execute";

describe("SHUTDOWN_ACTION", () => {
  it("is the action named shutdown", () => {
    expect(SHUTDOWN_ACTION).toBe("shutdown");
  });
});

describe("ShutdownActionHandler", () => {
  it("carries out the action of its name", () => {
    expect(new ShutdownActionHandler().getName()).toBe(SHUTDOWN_ACTION);
  });

  it("plans, previews and commits the shutdown by its name alone, with no objects to change, and is always committed", () => {
    const handler = new ShutdownActionHandler();

    expect(handler.plan()).toEqual({ name: SHUTDOWN_ACTION });
    expect(executePlan(handler, handler.plan())).toEqual({ name: SHUTDOWN_ACTION });
  });
});
