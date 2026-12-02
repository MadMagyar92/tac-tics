import type { AppConfig, Definition, DefinitionHandler, DefinitionKey, DefinitionService } from "@tac-tics/api";
import { loadAppConfigFile, loadScopeFile } from "./config";
import { isDefinitionKey, isPlainObject } from "./validators";

const freeze = <T>(value: T, seen = new WeakSet<object>()): T => {
    if (typeof value === "object" && value !== null && !seen.has(value)) {
        seen.add(value);
        Object.values(value).forEach((inner) => freeze(inner, seen));
        Object.freeze(value);
    }
    return value;
};

export abstract class MemoryDefinitionHandler<D extends Definition> implements DefinitionHandler<D> {
    private definitions = new Map<string, D>();

    protected constructor(readonly scope: string, path: string, config: AppConfig) {
        const { file, contents } = loadScopeFile<D>(config, scope, "definition", path);
        if (!Array.isArray(contents)) {
            throw new Error(`${file} must hold a list of definitions`);
        }
        try {
            const loaded = new Map<string, D>();
            contents.forEach((value, index) => {
                if (!isPlainObject(value) || !isDefinitionKey(value.definition)) {
                    throw new Error(`item ${index} is not a definition with a scope and a name`);
                }

                const definition = value as D;
                const { scope, name } = definition.definition;
                if (scope !== this.scope) {
                    throw new Error(`Definition "${name}" has the scope "${scope}", not "${this.scope}"`);
                }

                if (loaded.has(name)) {
                    throw new Error(`There is more than one ${this.scope} definition named "${name}"`);
                }
                loaded.set(name, freeze(definition));
            });
            this.definitions = loaded;
        } catch (error) {
            throw new Error(`${file}: ${(error as Error).message}`);
        }
    }

    loadAll(): Map<DefinitionKey, D> {
        return new Map([...this.definitions.values()].map((definition): [DefinitionKey, D] => {
            const { scope, name } = definition.definition;
            return [{ scope, name }, definition];
        }));
    }

    accept(key: DefinitionKey): boolean {
        return key.scope === this.scope;
    }

    get(key: DefinitionKey): D | undefined {
        return this.accept(key) ? this.definitions.get(key.name) : undefined;
    }
};

/**
 * Makes the handler of one scope's definitions, from the app config and the path it was read from.
 * Every handler a {@link DefinitionServiceImpl} is given the type of is made this way.
 */
export type DefinitionHandlerType = new (appConfigPath: string, appConfig: AppConfig) => MemoryDefinitionHandler<Definition>;

/**
 * Serves the definitions of every scope its handlers hold, by handing each call to the handler of the scope.
 * A scope no handler holds has no definitions.
 *
 * The app config is read once, when the service is made, and each handler is made from it then. A config that maps
 * definitions for a scope no handler holds is rejected.
 */
export class DefinitionServiceImpl implements DefinitionService {
    private readonly handlers: MemoryDefinitionHandler<Definition>[];

    constructor(appConfigPath: string, handlerTypes: DefinitionHandlerType[]) {
        const appConfig = loadAppConfigFile(appConfigPath);
        this.handlers = handlerTypes.map((HandlerType) => new HandlerType(appConfigPath, appConfig));
        const scopes = this.handlers.map((handler) => handler.scope);
        for (const { scope, definition } of appConfig) {
            if (definition !== undefined && !scopes.includes(scope)) {
                throw new Error(`App config ${appConfigPath} maps definitions for the unknown scope "${scope}"`);
            }
        }
    }

    loadAll<D extends Definition>(scope: string): Map<DefinitionKey, D> {
        return (this.handlers.find((handler) => handler.scope === scope)?.loadAll() ?? new Map()) as Map<DefinitionKey, D>;
    }

    get<D extends Definition>(key: DefinitionKey): D | undefined {
        return this.handlers.find((handler) => handler.accept(key))?.get(key) as D | undefined;
    }
};
