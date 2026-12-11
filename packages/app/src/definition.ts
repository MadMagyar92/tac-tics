import type { AppConfig, Definition, DefinitionHandler, DefinitionHandlerType, DefinitionKey, DefinitionService } from "@tac-tics/api";
import { freezeValue } from "./common";
import { loadAppConfigFile, loadScopeFile } from "./config";
import { isDefinitionKey, isPlainObject } from "./validators";

export abstract class MemoryDefinitionHandler<D extends Definition> implements DefinitionHandler<D> {
    private definitions = new Map<string, D>();

    protected constructor(private readonly scope: string, path: string, config: AppConfig) {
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
                loaded.set(name, freezeValue(definition));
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

    getScope(): string {
        return this.scope;
    }

    get(key: DefinitionKey): D | undefined {
        return key.scope === this.scope ? this.definitions.get(key.name) : undefined;
    }
};

/**
 * Serves the definitions of every scope its handlers hold, by handing each call to the handler of the scope.
 * Every call on a scope no handler holds throws an error.
 *
 * The app config is read once, when the service is made, and each handler is made from it then. A config that maps
 * definitions for a scope no handler holds is rejected.
 */
export class DefinitionServiceImpl implements DefinitionService {
    private readonly handlers: DefinitionHandler<Definition>[];

    constructor(appConfigPath: string, handlerTypes: DefinitionHandlerType[]) {
        const appConfig = loadAppConfigFile(appConfigPath);
        this.handlers = handlerTypes.map((HandlerType) => new HandlerType(appConfigPath, appConfig));
        for (const { scope, definition } of appConfig) {
            if (definition !== undefined && !this.handlers.some((handler) => handler.getScope() === scope)) {
                throw new Error(`App config ${appConfigPath} maps definitions for the unknown scope "${scope}"`);
            }
        }
    }

    loadAll<D extends Definition>(scope: string): Map<DefinitionKey, D> {
        return this.getHandler(scope).loadAll() as Map<DefinitionKey, D>;
    }

    get<D extends Definition>(key: DefinitionKey): D | undefined {
        return this.getHandler(key.scope).get(key) as D | undefined;
    }

    private getHandler(scope: string): DefinitionHandler<Definition> {
        const handler = this.handlers.find((handler) => handler.getScope() === scope);
        if (!handler) {
            throw new Error(`No definition handler accepts the scope "${scope}"`);
        }
        return handler;
    }
};
