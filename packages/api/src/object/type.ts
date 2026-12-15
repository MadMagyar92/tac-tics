import { DefinitionKey } from "../definition/type";

/**
 * Unique identifier for an object. Extend this to support foreign keys.
 */
export type Id = {
  id: string;
};

/**
 * A storeable object with its {@link Id} and {@link DefinitionKey}.
 */
export type BaseObject<I extends Id> = {
  identifier: I;
  definition: DefinitionKey;
};

/**
 * The addressable objects of a request, by their scope, such as the game and the unit of a unit. A request on the
 * server itself has none.
 */
export type ObjectInput = {};

/**
 * UI tile position for an object. (-1, -1) is the default off-map position.
 */
export type Position = {
  x: number;
  y: number;
}

/**
 * Contains a {@link BaseObject} that is shown in the UI with its {@link Position}.
 */
export type UiBaseObject<I extends Id>  = BaseObject<I> & {
  position: Position;
};
