import { AppConfigService } from "./config";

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

/**
 * A handler for the definitions of a single scope, loaded from its definition file.
 * It only answers for keys of its own scope.
 *
 * The definitions a handler gives are read-only, so they can be shared without
 * being copied.
 */
export interface DefinitionHandler<D extends Definition> extends AppConfigService<DefinitionKey, D> {

    /**
     * Check if the handler holds the definitions of a key's scope.
     * Only the scope is compared, so the name may still not be defined.
     *
     * @param key The definition key to check.
     * @returns `true` if the key is of the handler's scope, otherwise `false`.
     */
    accept(key: DefinitionKey): boolean;

    /**
     * Get the definition of a key.
     * A key of another scope is never defined by the handler.
     *
     * @param key The definition key to look up.
     * @returns The definition if the handler holds it, otherwise `undefined`.
     */
    get(key: DefinitionKey): D | undefined;
};

/**
 * A service for looking up the definitions of any scope. It hands each key to the
 * {@link DefinitionHandler} of the key's scope.
 *
 * The type of definition is the caller's to name, and it is not checked, so the
 * scope of the key should match the type asked for.
 */
export interface DefinitionService {

    /**
     * Load every definition of a scope from the handler of the scope.
     * A scope no handler holds has no definitions.
     *
     * @param scope The scope of the definitions.
     * @returns The definitions of the scope, keyed by their definition keys.
     */
    loadAll<D extends Definition>(scope: string): Map<DefinitionKey, D>;

    /**
     * Get the definition of a key from the handler of its scope.
     * A key whose scope no handler holds is not defined.
     *
     * @param key The definition key to look up.
     * @returns The definition if it exists, otherwise `undefined`.
     */
    get<D extends Definition>(key: DefinitionKey): D | undefined;
};
