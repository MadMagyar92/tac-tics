import type { Definition } from "@tac-tics/api";
import type { UnitDefinition } from "@tac-tics/api-aw";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanUp, copyConfig, getScopeFileFromConfig, realAppConfig, scopeItem } from "../../__test__/config";
import { AWDefinitionServiceImpl } from "../service";

afterEach(cleanUp);

const read = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Definition[];
const write = (file: string, value: unknown) => writeFileSync(file, JSON.stringify(value));

/** The definition files of the config copy in `directory`, by scope. */
const definitionFile = (directory: string, scope: string) => getScopeFileFromConfig(directory, scope, "definition");

describe("AWDefinitionServiceImpl", () => {
    describe("with the repo's own config", () => {
        it("starts", () => {
            expect(() => new AWDefinitionServiceImpl(realAppConfig)).not.toThrow();
        });

        it.each([
            ["attack", 20],
            ["capture", 2],
            ["deploy", 3],
            ["game", 7],
            ["move", 7],
            ["outpost", 5],
            ["player", 5],
            ["supply", 1],
            ["team", 3],
            ["terrain", 9],
            ["transport", 4],
            ["unit", 18],
        ])("serves every %s definition in its file (%i of them)", (scope, count) => {
            const service = new AWDefinitionServiceImpl(realAppConfig);
            const definitions = read(definitionFile(dirname(realAppConfig), scope));
            expect(definitions).toHaveLength(count);
            for (const definition of definitions) expect(service.get(definition.definition)).toEqual(definition);
        });

        it("serves what the files say", () => {
            const service = new AWDefinitionServiceImpl(realAppConfig);
            expect(service.get({ scope: "game", name: "2-player" })).toEqual({ definition: { scope: "game", name: "2-player" }, turnsMax: 100, playersMax: 2, unitsMax: 50, teams: [] });
            expect(service.get({ scope: "stealth", name: "sub" })).toEqual({ definition: { scope: "stealth", name: "sub" }, cost: 5, allowed: ["cruiser", "sub"].map((name) => ({ unit: { scope: "unit", name } })) });
            expect(service.get({ scope: "player", name: "orange-star" })).toEqual({ definition: { scope: "player", name: "orange-star" }, fundsMax: 999999 });
            expect(service.get({ scope: "terrain", name: "mountain" })).toEqual({ definition: { scope: "terrain", name: "mountain" }, defense: 4 });
            expect(service.get({ scope: "outpost", name: "factory" })).toEqual({ definition: { scope: "outpost", name: "factory" }, defense: 3, headquarters: false, deploy: { scope: "deploy", name: "factory" }, repair: { scope: "deploy", name: "factory" } });
            expect(service.get({ scope: "outpost", name: "city" })).toEqual({ definition: { scope: "outpost", name: "city" }, defense: 3, headquarters: false, repair: { scope: "deploy", name: "factory" } });
            expect(service.get({ scope: "deploy", name: "airport" })).toEqual({
                definition: { scope: "deploy", name: "airport" },
                allowed: ["t-copter", "b-copter", "fighter", "bomber"].map((name) => ({ unit: { scope: "unit", name } })),
            });
            expect(service.get({ scope: "unit", name: "tank" })).toEqual({
                definition: { scope: "unit", name: "tank" },
                fundsCost: 7000,
                fuelMax: 60,
                fuelDaily: 0,
                moveMax: 6,
                move: { scope: "move", name: "tread" },
                ignoreDefense: false,
                attacks: [
                    { scope: "attack", name: "tank1" },
                    { scope: "attack", name: "tank2" },
                ],
            });
            expect(service.get<Definition & { cost: { terrain: { name: string }; cost: number }[] }>({ scope: "move", name: "foot" })!.cost.find((c) => c.terrain.name === "mountain")).toEqual({
                terrain: { scope: "terrain", name: "mountain" },
                cost: 2,
            });
            expect(service.get<Definition & { ammoMax: number; rangeMin: number }>({ scope: "attack", name: "tank1" })).toMatchObject({ ammoMax: 9, rangeMin: 1 });
            expect(service.get({ scope: "capture", name: "infantry" })).toEqual({
                definition: { scope: "capture", name: "infantry" },
                allowed: ["airport", "city", "factory", "headquarters", "port"].map((name) => ({ outpost: { scope: "outpost", name } })),
            });
            expect(service.get({ scope: "transport", name: "apc" })).toEqual({
                definition: { scope: "transport", name: "apc" },
                maxUnits: 1,
                allowed: [{ unit: { scope: "unit", name: "infantry" } }, { unit: { scope: "unit", name: "mech" } }],
            });
        });

        it("ignores the defense of every square for the air units, and for no other unit", () => {
            const service = new AWDefinitionServiceImpl(realAppConfig);

            for (const unit of service.loadAll<UnitDefinition>("unit").values()) {
                expect(unit.ignoreDefense, unit.definition.name).toBe(unit.move.name === "air");
            }
        });

        it("moves the lander and the cruiser 6 squares, and the sub and the battleship 5", () => {
            const service = new AWDefinitionServiceImpl(realAppConfig);
            const moves = ["lander", "cruiser", "sub", "battleship"].map((name) => service.get<UnitDefinition>({ scope: "unit", name })?.moveMax);

            expect(moves).toEqual([6, 6, 5, 5]);
        });

        it.each(["capture", "supply", "transport"] as const)("names a served %s definition, named after the unit, in every unit that names one, and names every one of them in one unit", (scope) => {
            const service = new AWDefinitionServiceImpl(realAppConfig);
            const units = (read(definitionFile(dirname(realAppConfig), "unit")) as UnitDefinition[]).filter((unit) => unit[scope] !== undefined);
            for (const unit of units) {
                const key = unit[scope];
                expect(key && service.get(key)?.definition, unit.definition.name).toEqual({ scope, name: unit.definition.name });
            }
            expect(units.map(({ definition }) => definition.name).sort()).toEqual(read(definitionFile(dirname(realAppConfig), scope)).map(({ definition }) => definition.name).sort());
        });

        it("keeps no actions in any unit, nor capturable in any terrain: units name their capture, supply and transport definitions instead", () => {
            for (const unit of read(definitionFile(dirname(realAppConfig), "unit"))) expect(unit, unit.definition.name).not.toHaveProperty("actions");
            for (const terrain of read(definitionFile(dirname(realAppConfig), "terrain"))) expect(terrain, terrain.definition.name).not.toHaveProperty("capturable");
        });

        it("gives nothing for a name that is not defined", () => {
            expect(new AWDefinitionServiceImpl(realAppConfig).get({ scope: "unit", name: "battle-mech" })).toBeUndefined();
        });

        it("refuses to get a key of a scope that has no definitions", () => {
            expect(() => new AWDefinitionServiceImpl(realAppConfig).get({ scope: "weather", name: "rain" })).toThrow('No definition handler accepts the scope "weather"');
        });

        it("gives nothing for a name that is defined, but in another scope", () => {
            const service = new AWDefinitionServiceImpl(realAppConfig);
            expect(service.get({ scope: "attack", name: "tank" })).toBeUndefined(); // "tank" is a unit
            expect(service.get({ scope: "unit", name: "tank" })).toBeDefined();
        });

        it.each(["attack", "capture", "game", "map", "move", "outpost", "player", "supply", "terrain", "transport", "unit"])("loads every %s definition in its file, in order, keyed by its definition key", (scope) => {
            const definitions = new AWDefinitionServiceImpl(realAppConfig).loadAll(scope);
            expect([...definitions.values()]).toEqual(read(definitionFile(dirname(realAppConfig), scope)));
            for (const [key, definition] of definitions) expect(key).toEqual(definition.definition);
        });

        it("refuses to load a scope that has no definitions", () => {
            expect(() => new AWDefinitionServiceImpl(realAppConfig).loadAll("weather")).toThrow('No definition handler accepts the scope "weather"');
        });

        it("serves definitions that nobody can change", () => {
            const service = new AWDefinitionServiceImpl(realAppConfig);
            const tank = service.get<Definition & { fuelMax: number }>({ scope: "unit", name: "tank" })!;
            expect(() => {
                tank.fuelMax = 1;
            }).toThrow(TypeError);
            expect(service.get<Definition & { fuelMax: number }>({ scope: "unit", name: "tank" })!.fuelMax).toBe(60);
        });
    });

    describe("loading", () => {
        it("reads the files named by the app config, relative to the app config", () => {
            const { directory, appConfig } = copyConfig();
            write(definitionFile(directory, "terrain"), [{ definition: { scope: "terrain", name: "lava" }, defense: 9 }]);
            const service = new AWDefinitionServiceImpl(appConfig);
            expect(service.get({ scope: "terrain", name: "lava" })).toEqual({ definition: { scope: "terrain", name: "lava" }, defense: 9 });
            expect(service.get({ scope: "terrain", name: "plain" })).toBeUndefined();
        });

        it("follows the paths in the app config, wherever they point", () => {
            const { directory, appConfig } = copyConfig();
            write(join(directory, "somewhere-else.json"), [{ definition: { scope: "game", name: "solo" }, turnsMax: 1, playersMax: 1 }]);
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            scopeItem(config, "game").definition = "somewhere-else.json";
            write(appConfig, config);
            expect(new AWDefinitionServiceImpl(appConfig).get({ scope: "game", name: "solo" })).toBeDefined();
        });

        it("accepts an app config path relative to the working directory", () => {
            const { appConfig } = copyConfig();
            const service = new AWDefinitionServiceImpl(relative(process.cwd(), appConfig));
            expect(service.get({ scope: "unit", name: "tank" })).toBeDefined();
        });

        it("reads each file once, at start-up: later changes to the files are not seen", () => {
            const { directory, appConfig } = copyConfig();
            const service = new AWDefinitionServiceImpl(appConfig);
            write(definitionFile(directory, "terrain"), []);
            expect(service.get({ scope: "terrain", name: "plain" })).toBeDefined();
            expect(new AWDefinitionServiceImpl(appConfig).get({ scope: "terrain", name: "plain" })).toBeUndefined();
        });

        it("accepts a scope that has no definitions to load, such as one that only has objects", () => {
            const { directory, appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            config.push({ scope: "weather", object: "object/weather.json" });
            write(appConfig, config);
            write(join(directory, "object", "weather.json"), []);
            expect(() => new AWDefinitionServiceImpl(appConfig)).not.toThrow();
        });
    });

    describe("rejecting a config that cannot be used", () => {
        it("fails when the app config cannot be read", () => {
            const { directory } = copyConfig();
            expect(() => new AWDefinitionServiceImpl(join(directory, "missing.json"))).toThrow("cannot be parsed");
        });

        it("fails when the app config is not valid", () => {
            const { appConfig } = copyConfig();
            write(appConfig, { nothing: true });
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(`Invalid app config ${appConfig}`);
        });

        it.each(["game", "attack", "player", "terrain", "unit"])("fails when the app config has no definition file for %s", (scope) => {
            const { appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            delete scopeItem(config, scope).definition;
            write(appConfig, config);
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(`scope "${scope}" needs a definition file`);
        });

        it("fails when the app config leaves a scope with neither a definition file nor an object file", () => {
            const { appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            delete scopeItem(config, "capture").definition;
            delete scopeItem(config, "capture").object;
            write(appConfig, config);
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow('scope "capture" must have a definition file or an object file');
        });

        it("fails when the app config maps definitions for a scope nothing handles", () => {
            const { appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            config.push({ scope: "weather", definition: "definition/weather.config.json" });
            write(appConfig, config);
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(`maps definitions for the unknown scope "weather"`);
        });

        it("reports the first unknown scope in the app config when there are several", () => {
            const { appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            config.push({ scope: "weather", definition: "definition/weather.config.json" });
            config.push({ scope: "ocean", definition: "definition/ocean.config.json" });
            write(appConfig, config);
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow('the unknown scope "weather"');
        });

        it("loads the scopes in a fixed order, so the first broken file is the one reported", () => {
            const { directory, appConfig } = copyConfig();
            writeFileSync(definitionFile(directory, "unit"), "[ not json");
            writeFileSync(definitionFile(directory, "game"), "[ not json");
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(definitionFile(directory, "game"));
        });

        it("fails, naming the file, when a definition file is missing", () => {
            const { directory, appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            scopeItem(config, "unit").definition = "definition/unit.nowhere.json";
            write(appConfig, config);
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(`${join(directory, "definition", "unit.nowhere.json")} cannot be parsed`);
        });

        it("fails, naming the file, when a definition file is not valid JSON", () => {
            const { directory, appConfig } = copyConfig();
            writeFileSync(definitionFile(directory, "player"), "[ not json");
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(`${definitionFile(directory, "player")} cannot be parsed`);
        });

        it.each([["an object", {}], ["null", null], ["a string", "text"]])("fails, naming the file, when a definition file holds %s instead of a list", (_what, value) => {
            const { directory, appConfig } = copyConfig();
            write(definitionFile(directory, "game"), value);
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(`${definitionFile(directory, "game")} must hold a list of definitions`);
        });

        it("fails, naming the file, when a definition file holds a definition of another scope", () => {
            const { directory, appConfig } = copyConfig();
            const stray = read(definitionFile(directory, "unit"))[0];
            write(definitionFile(directory, "game"), [...read(definitionFile(directory, "game")), stray]);
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(`${definitionFile(directory, "game")}: Definition "${stray.definition.name}" has the scope "unit", not "game"`);
        });

        it("fails, naming the file, when a definition file defines a name twice", () => {
            const { directory, appConfig } = copyConfig();
            const games = read(definitionFile(directory, "game"));
            write(definitionFile(directory, "game"), [...games, games[0]]);
            expect(() => new AWDefinitionServiceImpl(appConfig)).toThrow(`${definitionFile(directory, "game")}: There is more than one game definition named "${games[0].definition.name}"`);
        });
    });
});
