import { AppConfigService } from "../config/service";
import { AppConfig } from "../config/type";
import { BaseObject, Id } from "./type";

/**
 * A handler for the objects of a single scope, loaded from its object file and
 * held in memory. Every object it gives is a copy, so changing one changes nothing
 * it holds until it is saved.
 *
 * Objects are held by their whole identifier, so objects that belong to different
 * games or units can share an id.
 */
export interface ObjectHandler<I extends Id, O extends BaseObject<I>> extends AppConfigService<I, O> {

  /**
   * Get the scope of the objects the handler holds.
   * Each handler holds exactly one scope, which no other handler holds.
   *
   * @returns The scope of the objects.
   */
  getScope(): string;

  /**
   * Load every object that belongs to a game.
   * Objects whose identifier names no game, such as games, maps and terrain, are never given.
   *
   * @param gameId The id of the game the objects belong to.
   * @returns The objects of the game, keyed by their identifiers.
   */
  loadAllFromGame(gameId: string): Map<I, O>;

  /**
   * Write every object held back to the object file.
   * Until then, saving an object only changes what the handler holds in memory.
   *
   * @returns Every object held, keyed by its identifier.
   */
  saveAll(): Map<I, O>;

  /**
   * Write the objects of a game held back to the object file, leaving every other object there as it was last written.
   * The objects of a game are the game itself, of the scope `game`, and every object whose identifier names the game.
   *
   * @param gameId The id of the game whose objects are written.
   * @returns The objects of the game written, keyed by their identifiers.
   */
  saveAllForGame(gameId: string): Map<I, O>;

  /**
   * Hold an object in place of any held with the same identifier.
   * The definition of the object must be of the handler's scope.
   *
   * @param object The object to hold.
   * @returns The identifier of the object.
   */
  save(object: O): I;

  /**
   * Load the object of an identifier.
   * Every field of the identifier must match, not just its id.
   *
   * @param identifier The identifier of the object.
   * @returns The object if it is held, otherwise `undefined`.
   */
  load(identifier: I): O | undefined;

  /**
   * Stop holding the object of an identifier.
   * Nothing that belongs to the object is deleted with it.
   *
   * @param identifier The identifier of the object.
   * @returns The object that was held, otherwise `undefined`.
   */
  delete(identifier: I): O | undefined;
};

/**
 * The constructor of an {@link ObjectHandler}, made on the app config an
 * {@link ObjectService} reads and the path it was read from.
 *
 * Any class implementing {@link ObjectHandler} with this constructor signature
 * satisfies the type, so handlers are registered by class rather than by instance.
 */
export interface ObjectHandlerType {

  /**
   * Make the {@link ObjectHandler} of one scope's objects from the app config.
   * Every handler is made once, when the {@link ObjectService} is made.
   *
   * @param appConfigPath The path the app config was read from.
   * @param appConfig The app config, which names the object file of each scope.
   * @returns The {@link ObjectHandler} of a single scope.
   */
  new (appConfigPath: string, appConfig: AppConfig): ObjectHandler<Id, BaseObject<Id>>;
};

/**
 * A service for loading and saving the objects of any scope. It hands each call to
 * the {@link ObjectHandler} of the scope it names.
 *
 * Every call on a scope no handler holds throws an error.
 */
export interface ObjectService {

  /**
   * Load every object of a scope.
   * Loading a scope no handler holds throws an error.
   *
   * @param scope The scope of the objects.
   * @returns The objects of the scope, keyed by their identifiers.
   */
  loadAll<O extends BaseObject<Id>>(scope: string): Map<O["identifier"], O>;

  /**
   * Load every object of a scope that belongs to a game.
   * Only the objects of the game are copied, so it costs less than filtering every object of the scope.
   *
   * @param scope The scope of the objects.
   * @param gameId The id of the game the objects belong to.
   * @returns The objects of the game, keyed by their identifiers.
   */
  loadAllFromGame<O extends BaseObject<Id>>(scope: string, gameId: string): Map<O["identifier"], O>;

  /**
   * Write the objects of every scope back to the object file of their scope, each file in full before the next.
   * Until then, saving an object only changes what the handler of its scope holds in memory.
   */
  saveAll(): void;

  /**
   * Write the objects of a game back to the object file of their scope, each file in full before the next, leaving the objects of other games there as they were last written.
   * The objects of a game are the game itself, of the scope `game`, and every object whose identifier names the game, so the changes to any other game stay in memory alone.
   *
   * @param gameId The id of the game whose objects are written.
   */
  saveAllForGame(gameId: string): void;

  /**
   * Save an object to the handler of a scope.
   * Saving to a scope no handler holds throws an error.
   *
   * @param scope The scope of the object.
   * @param object The object to save.
   * @returns The identifier of the object.
   */
  save<O extends BaseObject<Id>>(scope: string, object: O): O["identifier"];

  /**
   * Load the object of an identifier from a scope.
   * Loading from a scope no handler holds throws an error.
   *
   * @param scope The scope of the object.
   * @param identifier The identifier of the object.
   * @returns The object if it is held, otherwise `undefined`.
   */
  load<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]): O | undefined;

  /**
   * Delete the object of an identifier from a scope.
   * Nothing that belongs to the object is deleted with it.
   *
   * @param scope The scope of the object.
   * @param identifier The identifier of the object.
   * @returns The object that was deleted, otherwise `undefined`.
   */
  delete<O extends BaseObject<Id>>(scope: string, identifier: O["identifier"]): O | undefined;
};
