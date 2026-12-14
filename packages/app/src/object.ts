import type { AppConfig, BaseObject, Id, ObjectHandler, ObjectHandlerType, ObjectService } from "@tac-tics/api";
import { getKeyFromId } from "./common";
import { loadAppConfigFile, loadScopeFile, saveObjectFile } from "./config";
import { isDefinitionKey, isId, isPlainObject } from "./validators";

export abstract class MemoryObjectHandler<I extends Id, O extends BaseObject<I>> implements ObjectHandler<I, O> {
    private objects = new Map<string, O>();
    private readonly file: string;

    protected constructor(private readonly scope: string, appConfigPath: string, appConfig: AppConfig) {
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
                const key = getKeyFromId(object.identifier);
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

    getScope(): string {
        return this.scope;
    }

    load(identifier: I): O | undefined {
        const object = this.objects.get(getKeyFromId(identifier));
        return object && structuredClone(object);
    }

    save(object: O): I {
        this.validate(object);
        this.objects.set(getKeyFromId(object.identifier), structuredClone(object));
        return object.identifier;
    }

    delete(identifier: I): O | undefined {
        const key = getKeyFromId(identifier);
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
 * Loads and saves the objects of every scope its handlers hold, by handing each call to the handler of the scope.
 * Every call on a scope no handler holds throws an error.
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
            if (object !== undefined && !this.handlers.some((handler) => handler.getScope() === scope)) {
                throw new Error(`App config ${appConfigPath} maps objects for the unknown scope "${scope}"`);
            }
        }
    }

    loadAll<O extends BaseObject<Id>>(scope: string): Map<O["identifier"], O> {
        return this.getHandler(scope).loadAll() as Map<O["identifier"], O>;
    }

    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string): Map<O["identifier"], O> {
        return this.getHandler(scope).loadAllFromGame(gameId) as Map<O["identifier"], O>;
    }

    saveAll(): void {
        for (const handler of this.handlers) {
            handler.saveAll();
        }
    }

    save<O extends BaseObject<Id>>(scope: string, object: O): O["identifier"] {
        return this.getHandler(scope).save(object) as O["identifier"];
    }

    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]): O | undefined {
        return this.getHandler(scope).load(identifier) as O | undefined;
    }

    delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]): O | undefined {
        return this.getHandler(scope).delete(identifier) as O | undefined;
    }

    private getHandler(scope: string): ObjectHandler<Id, BaseObject<Id>> {
        const handler = this.handlers.find((handler) => handler.getScope() === scope);
        if (!handler) {
            throw new Error(`No object handler accepts the scope "${scope}"`);
        }
        return handler;
    }
};
