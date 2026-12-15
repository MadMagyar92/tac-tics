/**
 * Identifies a definition by its scope and its name. The scope is the kind of
 * definition, such as `unit` or `terrain`, and the name is unique within it.
 */
export type DefinitionKey = {
  scope: string;
  name: string;
};

/**
 * Contains the rules of the game for one {@link DefinitionKey}, loaded from the
 * definition files of the app config. Definitions never change while the app runs.
 */
export type Definition = {
    definition: DefinitionKey;
};
