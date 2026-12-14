import { AppScope } from "@tac-tics/api-aw";
import { definitionRouter } from "@tac-tics/app";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { getScopeFileFromConfig, realAppConfig } from "../../__test__/config";
import { AWDefinitionServiceImpl } from "../../definition/service";

/** What a definition file of the repo's config holds. */
const definitionsOf = (scope: string): any[] => JSON.parse(readFileSync(getScopeFileFromConfig(dirname(realAppConfig), scope, "definition"), "utf8"));

const createApp = () => express().use("/definition", definitionRouter(new AWDefinitionServiceImpl(realAppConfig), Object.values(AppScope)));

describe("definitionRouter", () => {
  describe("GET /definition", () => {
    it("lists every scope there are definitions of, each of which lists its definitions", async () => {
      const app = createApp();
      const res = await request(app).get("/definition");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(["attack", "capture", "deploy", "game", "map", "move", "outpost", "player", "stealth", "supply", "team", "terrain", "transport", "unit", "win"]);
      for (const scope of res.body) expect((await request(app).get(`/definition/${scope}`)).body, scope).toEqual(definitionsOf(scope));
    });
  });

  describe("GET /definition/:scope", () => {
    it.each(["attack", "capture", "deploy", "game", "map", "move", "outpost", "player", "supply", "team", "terrain", "transport", "unit", "win"])("lists every %s definition, in the order of its file", async (scope) => {
      const res = await request(createApp()).get(`/definition/${scope}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual(definitionsOf(scope));
    });

    it("returns 404 for a scope that is not one of the game's", async () => {
      const res = await request(createApp()).get("/definition/weather");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Scope weather not found" });
    });
  });

  describe("GET /definition/:scope/:name", () => {
    it("gives the definition of the name in the scope", async () => {
      const res = await request(createApp()).get("/definition/unit/tank");
      expect(res.status).toBe(200);
      expect(res.body).toEqual(definitionsOf("unit").find(({ definition }) => definition.name === "tank"));
    });

    it("returns 404 for a name the scope does not define, even one another scope does", async () => {
      const app = createApp();
      expect((await request(app).get("/definition/unit/nope")).body).toEqual({ error: "Definition nope not found in scope unit" });
      expect((await request(app).get("/definition/attack/tank")).body).toEqual({ error: "Definition tank not found in scope attack" });
      expect((await request(app).get("/definition/weather/rain")).body).toEqual({ error: "Scope weather not found" });
    });
  });

  it("only lets a GET at the definitions", async () => {
    const app = createApp();
    for (const path of ["/definition", "/definition/unit", "/definition/unit/tank"]) {
      for (const method of ["post", "put", "delete"] as const) {
        expect((await request(app)[method](path)).status, `${method} ${path}`).toBe(404);
      }
    }
  });
});
