import { loadAppConfigFile, loadScopeFile } from "@tac-tics/app";
import { describe, expect, it } from "vitest";
import { realAppConfig } from "./config";

describe("loadAppConfigFile", () => {
    it("loads the repo's app config, which lists the scopes of every definition and object file", () => {
        const config = loadAppConfigFile(realAppConfig);
        expect(config.map((item) => item.scope)).toEqual(["attack", "capture", "deploy", "game", "map", "move", "outpost", "player", "stealth", "supply", "team", "terrain", "transport", "unit", "win"]);
        expect(config.filter((item) => item.object).map((item) => item.scope)).toEqual(["attack", "capture", "deploy", "game", "map", "move", "outpost", "player", "stealth", "supply", "team", "terrain", "transport", "unit", "win"]);
    });

    it("lists files in the repo's app config that all exist and hold a list", () => {
        const config = loadAppConfigFile(realAppConfig);
        for (const { scope, ...files } of config) {
            for (const kind of ["definition", "object"] as const) {
                if (files[kind] !== undefined) {
                    expect(Array.isArray(loadScopeFile(config, scope, kind, realAppConfig).contents), `${scope} ${kind}`).toBe(true);
                }
            }
        }
    });
});
