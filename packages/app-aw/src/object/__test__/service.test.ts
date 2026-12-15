import type { BaseObject, Id } from "@tac-tics/api";
import type { GameReferenceId, UnitObject } from "@tac-tics/api-aw";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanUp, copyConfig, getScopeFileFromConfig, realAppConfig, scopeItem } from "../../__test__/config";
import { AWObjectServiceImpl } from "../service";

afterEach(cleanUp);

const write = (file: string, value: unknown) => writeFileSync(file, JSON.stringify(value));

describe("AWObjectServiceImpl", () => {
    const scopes = ["attack", "capture", "deploy", "game", "map", "move", "outpost", "player", "supply", "terrain", "transport", "unit"];
    /** The scopes whose object file in the repo's config holds objects: no unit there is a transporter, captures or supplies, so it holds no transports, captures or supplies. */
    const filled = scopes.filter((scope) => scope !== "transport" && scope !== "capture" && scope !== "supply");
    const objectFile = (directory: string, scope: string) => getScopeFileFromConfig(directory, scope, "object");
    const readObjects = (file: string) => JSON.parse(readFileSync(file, "utf8")) as BaseObject<Id>[];

    describe("with the repo's own config", () => {
        it("starts", () => {
            expect(() => new AWObjectServiceImpl(realAppConfig)).not.toThrow();
        });

        it.each(filled)("gives every %s object of its file, by its identifier", (scope) => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const objects = readObjects(objectFile(dirname(realAppConfig), scope));
            expect(objects.length).toBeGreaterThan(0);
            for (const object of objects) expect(service.load(scope, object.identifier)).toEqual(object);
        });

        it("holds no transport objects, since no unit of its file is a transporter", () => {
            expect(new AWObjectServiceImpl(realAppConfig).loadAll("transport").size).toBe(0);
        });

        it("gives the object as the type asked for", () => {
            const identifier: GameReferenceId = { id: "unit-1", gameId: "game-1" };
            const unit = new AWObjectServiceImpl(realAppConfig).load<UnitObject>("unit", identifier);
            expect(unit?.health).toBe(100);
            expect(unit?.position).toEqual({ x: 3, y: 2 });
            expect(unit?.definition).toEqual({ scope: "unit", name: "tank" });
        });

        it("gives nothing for an identifier that is not held", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            expect(service.load("unit", { id: "unit-99", gameId: "game-1" } as Id)).toBeUndefined();
            expect(service.load("unit", { id: "unit-1", gameId: "game-2" } as Id)).toBeUndefined();
            expect(service.load("game", { id: "game-99" })).toBeUndefined();
        });

        it("gives nothing when the identifier does not have the fields of the scope's identifiers", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            expect(service.load("unit", { id: "unit-1" })).toBeUndefined();
            expect(service.load("game", { id: "game-1", gameId: "game-1" } as Id)).toBeUndefined();
        });

        it("looks in the scope it is asked for, and no other", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            expect(service.load("terrain", { id: "unit-1", gameId: "game-1" } as Id)).toBeUndefined();
            expect(service.load("unit", { id: "terrain-1", gameId: "game-1" } as Id)).toBeUndefined();
            expect(service.load("player", { id: "unit-1", gameId: "game-1" } as Id)).toBeUndefined();
        });

        it.each(["action", "weather", "", "constructor", "toString", "__proto__"])("refuses to load from the scope %j, which has no objects", (scope) => {
            expect(() => new AWObjectServiceImpl(realAppConfig).load(scope, { id: "unit-1", gameId: "game-1" } as Id)).toThrow(`No object handler accepts the scope "${scope}"`);
        });

        it("hands out copies, so that a change reaches the service only through the handler of the scope", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const identifier: GameReferenceId = { id: "unit-1", gameId: "game-1" };
            service.load<UnitObject>("unit", identifier)!.health = 1;
            expect(service.load<UnitObject>("unit", identifier)!.health).toBe(100);
        });

        it.each(scopes)("gives all the %s objects of its file, by their identifiers, with loadAll", (scope) => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const objects = readObjects(objectFile(dirname(realAppConfig), scope));
            const all = service.loadAll(scope);
            expect([...all.values()]).toEqual(objects);
            expect([...all.keys()]).toEqual(objects.map((object) => object.identifier));
        });

        it("gives the terrain of a map by the id of the map, and the outposts of a game by the id of the game", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            expect(service.load("terrain", { id: "terrain-000", mapId: "map-1" } as Id)?.definition).toEqual({ scope: "terrain", name: "sea" });
            expect(service.load("terrain", { id: "terrain-000", gameId: "game-1" } as Id)).toBeUndefined();
            expect(service.load("outpost", { id: "outpost-026", gameId: "game-1" } as Id)?.definition).toEqual({ scope: "outpost", name: "factory" });
            expect(service.load("outpost", { id: "outpost-026", mapId: "map-1" } as Id)).toBeUndefined();
        });

        it.each(["action", "weather", "", "constructor", "__proto__"])("refuses to loadAll the scope %j, which has no objects", (scope) => {
            expect(() => new AWObjectServiceImpl(realAppConfig).loadAll(scope)).toThrow(`No object handler accepts the scope "${scope}"`);
        });

        it.each(scopes)("gives the %s objects of its file that are in the game, by their identifiers, with loadAllFromGame", (scope) => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const objects = readObjects(objectFile(dirname(realAppConfig), scope)).filter(({ identifier }) => "gameId" in identifier && identifier.gameId === "game-1");
            expect([...service.loadAllFromGame(scope, "game-1").values()]).toEqual(objects);
            expect(service.loadAllFromGame(scope, "game-99").size).toBe(0);
        });

        it("gives the objects of the game alone with loadAllFromGame, leaving out those of another game", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const tank = service.load<UnitObject>("unit", { id: "unit-1", gameId: "game-1" })!;
            service.save<UnitObject>("unit", { ...tank, identifier: { id: "unit-1", gameId: "game-2" } });
            expect([...service.loadAllFromGame<UnitObject>("unit", "game-1").values()]).toEqual([tank]);
            expect([...service.loadAllFromGame<UnitObject>("unit", "game-2").values()].map(({ identifier }) => identifier)).toEqual([{ id: "unit-1", gameId: "game-2" }]);
        });

        it.each(["action", "weather", "", "constructor", "__proto__"])("refuses to loadAllFromGame the scope %j, which has no objects", (scope) => {
            expect(() => new AWObjectServiceImpl(realAppConfig).loadAllFromGame(scope, "game-1")).toThrow(`No object handler accepts the scope "${scope}"`);
        });

        it("serves what it is given to save: the saved object is seen by load and loadAll", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const identifier: GameReferenceId = { id: "unit-1", gameId: "game-1" };
            const tank = service.load<UnitObject>("unit", identifier)!;
            expect(service.save<UnitObject>("unit", { ...tank, health: 40 })).toEqual(identifier);
            expect(service.load<UnitObject>("unit", identifier)?.health).toBe(40);
            expect(service.loadAll<UnitObject>("unit").get(identifier)).toBeUndefined(); // keys are the identifiers, not copies of them
            expect([...service.loadAll<UnitObject>("unit").values()].map((unit) => unit.health)).toEqual([40]);
        });

        it("holds a new object under its own scope", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const tank = service.load<UnitObject>("unit", { id: "unit-1", gameId: "game-1" })!;
            service.save<UnitObject>("unit", { ...tank, identifier: { id: "unit-2", gameId: "game-1" } });
            expect(service.loadAll("unit").size).toBe(2);
            expect(service.load<UnitObject>("unit", { id: "unit-2", gameId: "game-1" })?.definition).toEqual(tank.definition);
            expect(service.loadAll("terrain").size).toBe(129);
        });

        it("refuses to save an object under a scope that is not its own", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const tank = service.load<UnitObject>("unit", { id: "unit-1", gameId: "game-1" })!;
            expect(() => service.save<UnitObject>("terrain", tank)).toThrow('The terrain objects cannot hold the object "unit-1"');
        });

        it.each(["action", "weather", ""])("refuses to save under the scope %j, which has no objects", (scope) => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const tank = service.load<UnitObject>("unit", { id: "unit-1", gameId: "game-1" })!;
            expect(() => service.save<UnitObject>(scope, tank)).toThrow(`No object handler accepts the scope "${scope}"`);
        });

        it("deletes an object, and gives it", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            const identifier: GameReferenceId = { id: "unit-1", gameId: "game-1" };
            const tank = service.load<UnitObject>("unit", identifier);
            expect(service.delete<UnitObject>("unit", identifier)).toEqual(tank);
            expect(service.load("unit", identifier)).toBeUndefined();
            expect(service.delete("unit", identifier)).toBeUndefined();
        });

        it("refuses to delete from a scope without objects", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            expect(() => service.delete("action", { id: "unit-1", gameId: "game-1" } as Id)).toThrow('No object handler accepts the scope "action"');
            expect(service.loadAll("unit").size).toBe(1);
        });

        it("gives nothing when it deletes an object it does not hold", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            expect(service.delete("unit", { id: "nope", gameId: "game-1" } as Id)).toBeUndefined();
            expect(service.loadAll("unit").size).toBe(1);
        });

        it("keeps the state of each scope apart from the others", () => {
            const service = new AWObjectServiceImpl(realAppConfig);
            service.delete("unit", { id: "unit-1", gameId: "game-1" } as Id);
            expect(service.loadAll("terrain").size).toBe(129);
            expect(service.load("game", { id: "game-1" })).toBeDefined();
        });

        it("does not share objects between services", () => {
            const one = new AWObjectServiceImpl(realAppConfig);
            const two = new AWObjectServiceImpl(realAppConfig);
            expect(one.load("game", { id: "game-1" })).toEqual(two.load("game", { id: "game-1" }));
            expect(one.load("game", { id: "game-1" })).not.toBe(two.load("game", { id: "game-1" }));
        });
    });

    describe("loading", () => {
        it("reads each file once, at start-up: later changes to the files are not seen", () => {
            const { directory, appConfig } = copyConfig();
            const service = new AWObjectServiceImpl(appConfig);
            write(objectFile(directory, "game"), []);
            expect(service.load("game", { id: "game-1" })).toBeDefined();
            expect(new AWObjectServiceImpl(appConfig).load("game", { id: "game-1" })).toBeUndefined();
        });

        it("accepts a scope that has no objects to load, such as one that only has definitions", () => {
            const { appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            config.push({ scope: "weather", definition: "definition/weather.config.json" });
            write(appConfig, config);
            expect(() => new AWObjectServiceImpl(appConfig)).not.toThrow();
        });
    });

    describe("saving all", () => {
        it("writes the objects every scope holds to its object file, which holds what was read until then", () => {
            const { directory, appConfig } = copyConfig();
            const service = new AWObjectServiceImpl(appConfig);
            service.delete("unit", { id: "unit-1", gameId: "game-1" } as Id);
            service.delete("game", { id: "game-1" });
            expect(readObjects(objectFile(directory, "game")).map(({ identifier }) => identifier.id)).toContain("game-1");

            service.saveAll();

            expect(readObjects(objectFile(directory, "game")).map(({ identifier }) => identifier.id)).not.toContain("game-1");
            expect(readObjects(objectFile(directory, "unit")).map(({ identifier }) => identifier.id)).not.toContain("unit-1");
            for (const scope of scopes) expect(readObjects(objectFile(directory, scope)), scope).toEqual([...service.loadAll(scope).values()]);
        });
    });

    describe("saving the objects of a game", () => {
        /** A service on a copy of the repo's config, which holds a game-2 in memory alone, copied from game-1 and its tank unit-1, whose turn and health are changed too. */
        const startWithTwoGames = () => {
            const { directory, appConfig } = copyConfig();
            const service = new AWObjectServiceImpl(appConfig);
            const game = service.load<BaseObject<Id> & { turn: number }>("game", { id: "game-1" })!;
            const unit = service.load<UnitObject>("unit", { id: "unit-1", gameId: "game-1" })!;
            service.save("game", { ...game, turn: 5 });
            service.save("unit", { ...unit, health: 10 });
            service.save("game", { ...game, identifier: { id: "game-2" } });
            service.save("unit", { ...unit, identifier: { id: "unit-1", gameId: "game-2" } });
            return { directory, appConfig, service, game, unit };
        };

        it("writes the objects of the game, the game itself included, to the object file of each scope, and none of another game", () => {
            const { directory, service, game, unit } = startWithTwoGames();

            service.saveAllForGame("game-1");

            expect(readObjects(objectFile(directory, "game"))).toEqual([{ ...game, turn: 5 }]);
            expect(readObjects(objectFile(directory, "unit"))).toEqual([{ ...unit, health: 10 }]);
        });

        it("keeps what it wrote for a game when it writes another, so each game is saved on its own", () => {
            const { directory, appConfig, service, game, unit } = startWithTwoGames();

            service.saveAllForGame("game-1");
            service.saveAllForGame("game-2");

            expect(readObjects(objectFile(directory, "game"))).toEqual([{ ...game, turn: 5 }, { ...game, identifier: { id: "game-2" } }]);
            expect(readObjects(objectFile(directory, "unit"))).toEqual([{ ...unit, health: 10 }, { ...unit, identifier: { id: "unit-1", gameId: "game-2" } }]);
            for (const scope of scopes) expect([...new AWObjectServiceImpl(appConfig).loadAll(scope).values()], scope).toEqual([...service.loadAll(scope).values()]);
        });

        it("leaves the maps and their terrain, which belong to no game, as they were last written", () => {
            const { directory, service } = startWithTwoGames();
            const before = ["map", "terrain"].map((scope) => readObjects(objectFile(directory, scope)));
            service.delete("terrain", { id: "terrain-001", mapId: "map-1" } as Id);

            service.saveAllForGame("game-1");

            expect(["map", "terrain"].map((scope) => readObjects(objectFile(directory, scope)))).toEqual(before);
        });
    });

    describe("rejecting a config that cannot be used", () => {
        it("fails when the app config cannot be read", () => {
            const { directory } = copyConfig();
            expect(() => new AWObjectServiceImpl(join(directory, "missing.json"))).toThrow("cannot be parsed");
        });

        it("fails when the app config is not valid", () => {
            const { appConfig } = copyConfig();
            write(appConfig, { nothing: true });
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow(`Invalid app config ${appConfig}`);
        });

        it.each(scopes)("fails when the app config has no object file for %s", (scope) => {
            const { appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            delete scopeItem(config, scope).object;
            write(appConfig, config);
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow(`scope "${scope}" needs a object file`);
        });

        it("fails when the app config maps objects for a scope nothing handles", () => {
            const { directory, appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            config.push({ scope: "weather", object: "object/weather.json" });
            write(appConfig, config);
            write(objectFile(directory, "weather"), []);
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow(`maps objects for the unknown scope "weather"`);
        });

        it("reports the first unknown scope in the app config when there are several", () => {
            const { appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            config.push({ scope: "weather", object: "object/weather.json" });
            config.push({ scope: "ocean", object: "object/ocean.json" });
            write(appConfig, config);
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow('the unknown scope "weather"');
        });

        it("loads the scopes in a fixed order, so the first broken file is the one reported", () => {
            const { directory, appConfig } = copyConfig();
            writeFileSync(objectFile(directory, "unit"), "[ not json");
            writeFileSync(objectFile(directory, "game"), "[ not json");
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow(objectFile(directory, "game"));
        });

        it("fails, naming the file, when an object file is missing", () => {
            const { directory, appConfig } = copyConfig();
            const config = JSON.parse(readFileSync(appConfig, "utf8"));
            scopeItem(config, "unit").object = "object/unit.nowhere.json";
            write(appConfig, config);
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow(`${join(directory, "object", "unit.nowhere.json")} cannot be parsed`);
        });

        it("fails, naming the file, when an object file is not valid JSON", () => {
            const { directory, appConfig } = copyConfig();
            writeFileSync(objectFile(directory, "player"), "[ not json");
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow(`${objectFile(directory, "player")} cannot be parsed`);
        });

        it.each([["an object", {}], ["null", null], ["a string", "text"]])("fails, naming the file, when an object file holds %s instead of a list", (_what, value) => {
            const { directory, appConfig } = copyConfig();
            write(objectFile(directory, "game"), value);
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow(`${objectFile(directory, "game")} must hold a list of objects`);
        });

        it("fails, naming the file, when an object file holds an object of another scope", () => {
            const { directory, appConfig } = copyConfig();
            const stray = readObjects(objectFile(directory, "unit"))[0];
            write(objectFile(directory, "game"), [...readObjects(objectFile(directory, "game")), stray]);
            expect(() => new AWObjectServiceImpl(appConfig)).toThrow(`${objectFile(directory, "game")}: The game objects cannot hold the object "${stray.identifier.id}"`);
        });
    });
});
