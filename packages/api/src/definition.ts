import { AppConfig, AppConfigService } from "./config";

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
     * Check if the handler holds the definitions of a scope.
     * Each handler holds exactly one scope.
     *
     * @param scope The scope to check.
     * @returns `true` if the scope is the handler's, otherwise `false`.
     */
    accept(scope: string): boolean;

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
 * The constructor of a {@link DefinitionHandler}, made on the app config a
 * {@link DefinitionService} reads and the path it was read from.
 *
 * Any class implementing {@link DefinitionHandler} with this constructor signature
 * satisfies the type, so handlers are registered by class rather than by instance.
 */
export interface DefinitionHandlerType {

    /**
     * Make the {@link DefinitionHandler} of one scope's definitions from the app config.
     * Every handler is made once, when the {@link DefinitionService} is made.
     *
     * @param appConfigPath The path the app config was read from.
     * @param appConfig The app config, which names the definition file of each scope.
     * @returns The {@link DefinitionHandler} of a single scope.
     */
    new (appConfigPath: string, appConfig: AppConfig): DefinitionHandler<Definition>;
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
     * Loading a scope no handler holds throws an error.
     *
     * @param scope The scope of the definitions.
     * @returns The definitions of the scope, keyed by their definition keys.
     */
    loadAll<D extends Definition>(scope: string): Map<DefinitionKey, D>;

    /**
     * Get the definition of a key from the handler of its scope.
     * Getting a key whose scope no handler holds throws an error.
     *
     * @param key The definition key to look up.
     * @returns The definition if it exists, otherwise `undefined`.
     */
    get<D extends Definition>(key: DefinitionKey): D | undefined;
};
