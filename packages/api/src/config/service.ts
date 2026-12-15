/**
 * A service for the values of a single scope, loaded from the file the app config
 * names for the scope. Each value is keyed by what identifies it within the scope.
 *
 * It is the base of the handlers of definitions and of objects, each of which holds
 * the definitions or the objects of one scope.
 */
export interface AppConfigService<K, V> {

  /**
   * Load every value of the scope the service holds.
   * No value given can change what the service holds, since each is either a copy or read-only.
   *
   * @returns The values of the scope, keyed by what identifies them.
   */
  loadAll(): Map<K, V>;
};
