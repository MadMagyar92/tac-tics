import { describe, expect, it } from "vitest";
import { freezeValue, getKeyFromId } from "../common";

/** The identifier of unit-1 of game-1. */
const unitId = { id: "unit-1", gameId: "game-1" };

describe("getKeyFromId", () => {
  it("gives the same key for the same fields, whatever order they are in", () => {
    const reordered = { gameId: "game-1", id: "unit-1" };

    expect(getKeyFromId(reordered)).toBe(getKeyFromId(unitId));
  });

  it.each([
    ["another id", { id: "unit-2", gameId: "game-1" }],
    ["another foreign key", { id: "unit-1", gameId: "game-2" }],
    ["no foreign key", { id: "unit-1" }],
    ["a foreign key more", { id: "unit-1", gameId: "game-1", unitId: "unit-1" }],
  ])("gives another key for %s", (_name, other) => {
    expect(getKeyFromId(other)).not.toBe(getKeyFromId(unitId));
  });
});

describe("freezeValue", () => {
  it("freezes the value and every object it holds, however deep", () => {
    const value = { a: { b: [{ c: 1 }] } };

    expect(freezeValue(value)).toBe(value);
    expect(Object.isFrozen(value)).toBe(true);
    expect(Object.isFrozen(value.a)).toBe(true);
    expect(Object.isFrozen(value.a.b)).toBe(true);
    expect(Object.isFrozen(value.a.b[0])).toBe(true);
  });

  it("freezes a value that holds itself", () => {
    const value: { self?: unknown; inner: { c: number } } = { inner: { c: 1 } };
    value.self = value;

    freezeValue(value);

    expect(Object.isFrozen(value)).toBe(true);
    expect(Object.isFrozen(value.inner)).toBe(true);
  });

  it.each([["null", null], ["undefined", undefined], ["a string", "text"], ["a number", 3]])("gives %s back as it is", (_name, value) => {
    expect(freezeValue(value)).toBe(value);
  });
});
