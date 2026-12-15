import type { AppConfig, BaseObject, Id, ObjectHandler, ObjectHandlerType, ObjectService } from "@tac-tics/api";
import { getKeyFromId } from "./common";
import { loadAppConfigFile, loadScopeFile, saveObjectFile } from "./config";
import { isDefinitionKey, isId, isPlainObject } from "./validators";

const GAME_SCOPE = "game";

export abstract class MemoryObjectHandlerImpl<I extends Id, O extends BaseObject<I>> implements ObjectHandler<I, O> {
    private objects = new Map<string, O>();
    private stored = new Map<string, O>();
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
            this.stored = new Map(loaded);
        } catch (error) {
            throw new Error(`${file}: ${(error as Error).message}`);
        }
    }

    loadAll(): Map<I, O> {
        return this.copyObjects([...this.objects.values()]);
    }

    private copyObjects(objects: O[]): Map<I, O> {
        return new Map(objects.map((object): [I, O] => {
            const copy = structuredClone(object);
            return [copy.identifier, copy];
        }));
    }

    loadAllFromGame(gameId: string): Map<I, O> {
        return this.copyObjects([...this.objects.values()].filter(({ identifier }) => "gameId" in identifier && identifier.gameId === gameId));
    }

    saveAll(): Map<I, O> {
        saveObjectFile(this.file, this.objects);
        this.stored = new Map(this.objects);
        return this.loadAll();
    }

    saveAllForGame(gameId: string): Map<I, O> {
        const written = new Map([...this.stored].filter(([key, { identifier }]) => !this.isPartOfGame(identifier, gameId) || this.objects.has(key)));
        for (const [key, object] of this.objects) {
            if (this.isPartOfGame(object.identifier, gameId)) {
                written.set(key, object);
            }
        }
        saveObjectFile(this.file, written);
        this.stored = written;
        return this.copyObjects([...written.values()].filter(({ identifier }) => this.isPartOfGame(identifier, gameId)));
    }

    private isPartOfGame(identifier: I, gameId: string): boolean {
        return "gameId" in identifier ? identifier.gameId === gameId : this.scope === GAME_SCOPE && identifier.id === gameId;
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

    saveAllForGame(gameId: string): void {
        for (const handler of this.handlers) {
            handler.saveAllForGame(gameId);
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

export class StagedObjectServiceImpl implements ObjectService {
    private readonly changes = new Map<string, Map<string, BaseObject<Id> | undefined>>();

    constructor(private readonly objectService: ObjectService) {}

    loadAll<O extends BaseObject<Id>>(scope: string): Map<O["identifier"], O> {
        return this.layChanges(scope, this.objectService.loadAll<O>(scope), () => true);
    }

    private layChanges<O extends BaseObject<Id>>(scope: string, objects: Map<O["identifier"], O>, isHeld: (identifier: Id) => boolean): Map<O["identifier"], O> {
        const laid = new Map([...objects.values()].map((object): [string, O] => [getKeyFromId(object.identifier), object]));
        for (const [key, object] of this.getChangesFromScope(scope)) {
            if (!object) {
                laid.delete(key);
            } else if (isHeld(object.identifier)) {
                laid.set(key, structuredClone(object) as O);
            }
        }
        return new Map([...laid.values()].map((object): [O["identifier"], O] => [object.identifier, object]));
    }

    private getChangesFromScope(scope: string): Map<string, BaseObject<Id> | undefined> {
        const changes = this.changes.get(scope) ?? new Map<string, BaseObject<Id> | undefined>();
        this.changes.set(scope, changes);
        return changes;
    }

    loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string): Map<O["identifier"], O> {
        return this.layChanges(scope, this.objectService.loadAllFromGame<O>(scope, gameId), (identifier) => "gameId" in identifier && identifier.gameId === gameId);
    }

    saveAll(): void {
        throw new Error("The objects of a staged object service cannot be saved to their object files");
    }

    saveAllForGame(_gameId: string): void {
        throw new Error("The objects of a staged object service cannot be saved to their object files");
    }

    save<O extends BaseObject<Id>>(scope: string, object: O): O["identifier"] {
        this.getChangesFromScope(scope).set(getKeyFromId(object.identifier), structuredClone(object));
        return object.identifier;
    }

    load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]): O | undefined {
        const changes = this.getChangesFromScope(scope);
        const key = getKeyFromId(identifier);
        if (!changes.has(key)) {
            return this.objectService.load<O>(scope, identifier);
        }
        const object = changes.get(key);
        return object && (structuredClone(object) as O);
    }

    delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]): O | undefined {
        const object = this.load<O>(scope, identifier);
        this.getChangesFromScope(scope).set(getKeyFromId(identifier), undefined);
        return object;
    }
};
