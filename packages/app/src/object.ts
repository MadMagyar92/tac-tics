import type { AppConfig, BaseObject, Id, ObjectHandler, ObjectService } from "@tac-tics/api";
import { loadAppConfigFile, loadScopeFile, saveObjectFile } from "./config";
import { isDefinitionKey, isPlainObject } from "./validators";

const isId = (value: unknown): value is Id => {
    return isPlainObject(value) && typeof value.id === "string";
};

const keyOf = (identifier: Id): string => {
    const fields: Record<string, unknown> = identifier;
    return JSON.stringify(Object.keys(fields).sort().map((name) => [name, fields[name]]));
};

export abstract class MemoryObjectHandler<I extends Id, O extends BaseObject<I>> implements ObjectHandler<I, O> {
    private objects = new Map<string, O>();
    private readonly file: string;

    protected constructor(readonly scope: string, appConfigPath: string, appConfig: AppConfig) {
        const { file, contents } = loadScopeFile<O>(appConfig, scope, "object", appConfigPath);
        this.file = file;
        if (!Array.isArray(contents)) {
            throw new Error(`${file} must hold a list of objects`);
        }
        try {
            const loaded = new Map<string, O>();
            contents.forEach((value, index) => {
                if (!isPlainObject(value) || !isId(value.identifier) || !isDefinitionKey(value.definition)) {
                    throw new Error(`item ${index} is not an object with an identifier and a definition`);
                }
                const object = this.validate(value as O);
                const key = keyOf(object.identifier);
                if (loaded.has(key)) {
                    throw new Error(`there is more than one object with the identifier ${key}`);
                }
                loaded.set(key, object);
            });
            this.objects = loaded;
        } catch (error) {
            throw new Error(`${file}: ${(error as Error).message}`);
        }
    }

    loadAll(): Map<I, O> {
        return new Map([...this.objects.values()].map((object): [I, O] => {
            const copy = structuredClone(object);
            return [copy.identifier, copy];
        }));
    }

    loadAllFromGame(gameId: string): Map<I, O> {
        return new Map([...this.objects.values()].filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId).map((object): [I, O] => {
            const copy = structuredClone(object);
            return [copy.identifier, copy];
        }));
    }

    saveAll(): Map<I, O> {
        saveObjectFile(this.file, this.objects);
        return this.loadAll();
    }

    accept(scope: string): boolean {
        return scope === this.scope;
    }

    load(identifier: I): O | undefined {
        const object = this.objects.get(keyOf(identifier));
        return object && structuredClone(object);
    }

    save(object: O): I {
        this.validate(object);
        this.objects.set(keyOf(object.identifier), structuredClone(object));
        return object.identifier;
    }

    delete(identifier: I): O | undefined {
        const key = keyOf(identifier);
        const object = this.objects.get(key);
        this.objects.delete(key);
        return object;
    }

    private validate(object: O): O {
        if (object.definition.scope !== this.scope) {
            throw new Error(`The ${this.scope} objects cannot hold the object "${object.identifier.id}", whose definition has the scope "${object.definition.scope}"`);
        }
        return object;
    }
};

/**
 * Makes the handler of one scope's objects, from the app config and the path it was read from.
 * Every handler an {@link ObjectServiceImpl} is given the type of is made this way.
 */
export type ObjectHandlerType = new (appConfigPath: string, appConfig: AppConfig) => ObjectHandler<Id, BaseObject<Id>>;

/**
 * Loads and saves the objects of every scope its handlers hold, by handing each call to the handler of the scope.
 * Loading from a scope no handler holds gives nothing, while saving to one fails.
 *
 * The app config is read once, when the service is made, and each handler is made from it then. A config that maps
 * objects for a scope no handler holds is rejected.
 */
export class ObjectServiceImpl implements ObjectService {
    private readonly handlers: ObjectHandler<Id, BaseObject<Id>>[];

    constructor(appConfigPath: string, handlerTypes: ObjectHandlerType[]) {
        const appConfig = loadAppConfigFile(appConfigPath);
        this.handlers = handlerTypes.map((HandlerType) => new HandlerType(appConfigPath, appConfig));
        for (const { scope, object } of appConfig) {
            if (object !== undefined && !this.handlers.some((handler) => handler.accept(scope))) {
                throw new Error(`App config ${appConfigPath} maps objects for the unknown scope "${scope}"`);
            }
        }
    }

    loadAll<O extends BaseObject<Id>>(scope: string): Map<O["identifier"], O> {
        return (this.find(scope)?.loadAll() ?? new Map()) as Map<O["identifier"], O>;
    }

    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string): Map<O["identifier"], O> {
        return (this.find(scope)?.loadAllFromGame(gameId) ?? new Map()) as Map<O["identifier"], O>;
    }

    save<O extends BaseObject<Id>>(scope: string, object: O): O["identifier"] {
        return this.handlerOf(scope).save(object) as O["identifier"];
    }

    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]): O | undefined {
        return this.find(scope)?.load(identifier) as O | undefined;
    }

    delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]): O | undefined {
        return this.find(scope)?.delete(identifier) as O | undefined;
    }

    private find(scope: string): ObjectHandler<Id, BaseObject<Id>> | undefined {
        return this.handlers.find((handler) => handler.accept(scope));
    }

    private handlerOf(scope: string): ObjectHandler<Id, BaseObject<Id>> {
        const handler = this.find(scope);
        if (!handler) {
            throw new Error(`No object handler accepts the scope "${scope}"`);
        }
        return handler;
    }
};
