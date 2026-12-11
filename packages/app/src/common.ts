import type { Id } from "@tac-tics/api";

/**
 * Get the key an object is held by, made of every field of its identifier, sorted by name.
 * Identifiers with the same fields and values give the same key, whatever order their fields are in.
 *
 * @param identifier the identifier of an object, with its id and any foreign keys
 * @returns the fields of the identifier and their values, as a JSON string
 */
export function getKeyFromId(identifier: Id): string {
  const fields: Record<string, unknown> = identifier;
  return JSON.stringify(Object.keys(fields).sort().map((name) => [name, fields[name]]));
};

/**
 * Freeze a value and every object it holds, however deep, so none of them can change.
 * Each object is frozen once, so a value that holds itself is still frozen in full.
 *
 * @param value anything at all
 * @param seen the objects already frozen
 * @returns the value, now frozen
 */
export function freezeValue<T>(value: T, seen = new WeakSet<object>()): T {
  if (typeof value === "object" && value !== null && !seen.has(value)) {
    seen.add(value);
    Object.values(value).forEach((inner) => freezeValue(inner, seen));
    Object.freeze(value);
  }
  return value;
};
