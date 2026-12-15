/**
 * Names the files of a single scope, such as `unit`: the file of its definitions,
 * the file of its objects, or both. Each path is relative to the app config file.
 */
export type AppScopeConfig = {
  scope: string;
  definition?: string;
  object?: string;
};

/**
 * Contains the {@link AppScopeConfig} of every scope, read from the app config file.
 * The definition and object services each read it once, when they are made, and make
 * every handler they hold from it.
 */
export type AppConfig = AppScopeConfig[];
