import { type DefinitionKey, type Position } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import {
  isDefinitionKey,
  isId,
  isNonEmptyString,
  isPlainObject,
  sameKey,
  samePosition,
} from "../validators";

const key = (scope: string, name: string): DefinitionKey => ({ scope, name });

describe("isPlainObject", () => {
  it.each([
    ["an empty object", {}],
    ["an object", { a: 1 }],
    ["a parsed JSON object", JSON.parse('{ "a": { "b": [1] } }')],
    ["an object with no prototype", Object.create(null)],
    ["an instance of a class", new (class Thing {})()],
  ])("is true for %s", (_name, value) => {
    expect(isPlainObject(value)).toBe(true);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["an empty list", []],
    ["a list", [{ a: 1 }]],
    ["a string", "text"],
    ["a number", 3],
    ["zero", 0],
    ["a boolean", false],
    ["a function", () => ({})],
  ])("is false for %s", (_name, value) => {
    expect(isPlainObject(value)).toBe(false);
  });

  it("narrows the type so that its members can be read", () => {
    const value: unknown = { a: 1 };
    if (isPlainObject(value)) {
      expect(value.a).toBe(1);
    }
  });
});

describe("isNonEmptyString", () => {
  it.each(["a", " ", "0", "a longer text"])("is true for %j", (value) => {
    expect(isNonEmptyString(value)).toBe(true);
  });

  it.each([["the empty string", ""], ["null", null], ["undefined", undefined], ["a number", 3], ["zero", 0], ["a list of strings", ["a"]], ["an object", { length: 1 }]])(
    "is false for %s",
    (_name, value) => {
      expect(isNonEmptyString(value)).toBe(false);
    },
  );
});

describe("isId", () => {
  it.each([
    ["an id", { id: "unit-1" }],
    ["an empty id", { id: "" }],
    ["an id with foreign keys", { id: "unit-1", gameId: "game-1" }],
  ])("is true for %s", (_name, value) => {
    expect(isId(value)).toBe(true);
  });

  it.each([
    ["an object with no fields", {}],
    ["an object with only a foreign key", { gameId: "game-1" }],
    ["an object whose id is a number", { id: 1 }],
    ["a list of the id", ["unit-1"]],
    ["null", null],
    ["a string", "unit-1"],
  ])("is false for %s", (_name, value) => {
    expect(isId(value)).toBe(false);
  });
});

describe("isDefinitionKey", () => {
  it.each([
    ["a key", { scope: "unit", name: "tank" }],
    ["a key with empty strings", { scope: "", name: "" }],
    ["a key with more fields", { scope: "unit", name: "tank", extra: 1 }],
  ])("is true for %s", (_name, value) => {
    expect(isDefinitionKey(value)).toBe(true);
  });

  it.each([
    ["an object with no fields", {}],
    ["an object with only a scope", { scope: "unit" }],
    ["an object with only a name", { name: "tank" }],
    ["an object whose scope is a number", { scope: 1, name: "tank" }],
    ["an object whose name is a number", { scope: "unit", name: 1 }],
    ["a list of the two strings", ["unit", "tank"]],
    ["null", null],
    ["a string", "unit"],
  ])("is false for %s", (_name, value) => {
    expect(isDefinitionKey(value)).toBe(false);
  });
});

describe("sameKey", () => {
  const tank = key("unit", "tank");

  it("is true for keys with the same scope and name", () => {
    expect(sameKey(tank, { scope: "unit", name: "tank" })).toBe(true);
    expect(sameKey(tank, tank)).toBe(true);
  });

  it("is false when only the scope differs", () => {
    expect(sameKey(tank, { scope: "attack", name: "tank" })).toBe(false);
  });

  it("is false when only the name differs", () => {
    expect(sameKey(tank, { scope: "unit", name: "recon" })).toBe(false);
  });

  it("is false when both differ", () => {
    expect(sameKey(tank, { scope: "attack", name: "recon" })).toBe(false);
  });

  it("looks at the scope and the name only", () => {
    expect(sameKey({ ...tank, extra: 1 } as DefinitionKey, { ...tank, extra: 2 } as DefinitionKey)).toBe(true);
  });
});

describe("samePosition", () => {
  const square = { x: 3, y: 4 };

  it("is true for positions with the same x and y", () => {
    expect(samePosition(square, { x: 3, y: 4 })).toBe(true);
    expect(samePosition(square, square)).toBe(true);
  });

  it.each([
    ["only the x differs", { x: 4, y: 4 }],
    ["only the y differs", { x: 3, y: 3 }],
    ["both differ", { x: 5, y: 6 }],
    ["the x and the y are swapped", { x: 4, y: 3 }],
  ])("is false when %s", (_name, other) => {
    expect(samePosition(square, other)).toBe(false);
  });

  it("tells the off-map position from the squares of the map", () => {
    expect(samePosition({ x: -1, y: -1 }, { x: 0, y: 0 })).toBe(false);
    expect(samePosition({ x: -1, y: -1 }, { x: -1, y: -1 })).toBe(true);
  });

  it("looks at the x and the y only", () => {
    expect(samePosition({ ...square, extra: 1 } as Position, { ...square, extra: 2 } as Position)).toBe(true);
  });
});
