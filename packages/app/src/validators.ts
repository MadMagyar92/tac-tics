import type { DefinitionKey, Id, Position } from "@tac-tics/api";

/**
 * Check if a value is a plain object, whose members can be read by name.
 * Lists and `null` are left out, though both are objects too.
 *
 * @param value anything at all
 * @returns `true` if the value is an object that is neither `null` nor a list, `false` otherwise
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

/**
 * Check if a value is a string that holds at least one character.
 * Only the length is compared, so a string of spaces counts.
 *
 * @param value anything at all
 * @returns `true` if the value is a string that is not empty, `false` otherwise
 */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value !== "";
};

/**
 * Check if a value is an identifier, with an id that is a string.
 * Only the id is compared, so any foreign key the identifier holds is left out.
 *
 * @param value anything at all
 * @returns `true` if the value is a plain object whose id is a string, `false` otherwise
 */
export function isId(value: unknown): value is Id {
  return isPlainObject(value) && typeof value.id === "string";
};

/**
 * Check if a value is a definition key, with a scope and a name that are strings.
 * Only the scope and the name are compared, so any other member the key holds is left out.
 *
 * @param value anything at all
 * @returns `true` if the value is a plain object whose scope and name are strings, `false` otherwise
 */
export function isDefinitionKey(value: unknown): value is DefinitionKey {
  return isPlainObject(value) && typeof value.scope === "string" && typeof value.name === "string";
};

/**
 * Check if two definition keys name the same definition.
 * Only the scope and the name are compared, so anything else either key holds is left out.
 *
 * @param a first key with its scope and name
 * @param b second key with its scope and name
 * @returns `true` if both keys have the same scope and the same name, `false` otherwise
 */
export function sameKey(a: DefinitionKey, b: DefinitionKey): boolean {
  return a.scope === b.scope && a.name === b.name;
};

/**
 * Check if two positions are the same square.
 * Only the x and the y are compared, so anything else either position holds is left out.
 *
 * @param a first position with its x and y
 * @param b second position with its x and y
 * @returns `true` if both positions have the same x and the same y, `false` otherwise
 */
export function samePosition(a: Position, b: Position): boolean {
  return a.x === b.x && a.y === b.y;
};
