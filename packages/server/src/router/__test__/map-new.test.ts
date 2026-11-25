import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { type ActionService, type MapObject, type NewMapActionInput, type NewMapActionOutput, type NewMapActionPlan, type NewMapActionResult, Scope } from "@tac-tics/api";
import { NEW_MAP_ACTION, ObjectServiceImpl } from "@tac-tics/app";
import { createStubActionService, realAppConfig } from "../../../test/config";
import { newMapRouter } from "../map";

function createApp(newMapService: ActionService<NewMapActionInput, NewMapActionPlan, NewMapActionResult, NewMapActionOutput>, objectService: ObjectServiceImpl) {
  return express().use("/map", newMapRouter(newMapService, objectService));
}

/** A new-map service that accepts what `accepts` says, gives map-2 as the map's id, and saves that map to `objects`, if it is given them, when it executes. */
function createStubNewMapService(accepts: (newMap: NewMapActionInput) => boolean = () => true, objects?: ObjectServiceImpl) {
  const asked: NewMapActionInput[] = [];
  const executed: NewMapActionInput[] = [];
  const mapOf = ({ target }: NewMapActionInput): MapObject => ({ identifier: { id: "map-2" }, definition: target });
  const service = createStubActionService<NewMapActionInput, NewMapActionPlan, NewMapActionResult, NewMapActionOutput>({
    canPlan(newMap) {
      asked.push(newMap);
      return accepts(newMap);
    },
    execute(newMap) {
      executed.push(newMap);
      objects?.save<MapObject>(Scope.Map, mapOf(newMap));
      return { definition: newMap.definition, map: mapOf(newMap), terrains: [] };
    },
  });
  return { service, asked, executed };
}

function startObjects() {
  return new ObjectServiceImpl(realAppConfig);
}

describe("newMapRouter", () => {
  describe("POST /map", () => {
    it("builds the new map from the map definition named in the body", async () => {
      const { service, asked } = createStubNewMapService();

      await request(createApp(service, startObjects())).post("/map").send({ map: "the-circle" });

      expect(asked).toEqual([{ definition: NEW_MAP_ACTION, target: { scope: "map", name: "the-circle" } }]);
    });

    it("executes the new map, and gives the map of the id the service returned", async () => {
      const objects = startObjects();
      const { service, executed } = createStubNewMapService(() => true, objects);

      const res = await request(createApp(service, objects)).post("/map").send({ map: "the-circle" });

      expect(res.status).toBe(200);
      expect(executed).toHaveLength(1);
      expect(res.body).toEqual(objects.load<MapObject>(Scope.Map, { id: "map-2" }));
      expect(res.body.definition).toEqual({ scope: "map", name: "the-circle" });
    });

    it("leaves saving to the new-map service: it stores no map itself", async () => {
      const objects = startObjects();
      const maps = objects.loadAll<MapObject>(Scope.Map);
      const { service } = createStubNewMapService();

      await request(createApp(service, objects)).post("/map").send({ map: "the-circle" });

      expect(objects.loadAll<MapObject>(Scope.Map)).toEqual(maps);
    });

    it("returns 409 and executes nothing when plan does not accept the new map", async () => {
      const { service, executed } = createStubNewMapService(() => false);
      const res = await request(createApp(service, startObjects())).post("/map").send({ map: "nope" });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "Map nope cannot be created" });
      expect(executed).toEqual([]);
    });
  });

  describe("the map to create", () => {
    const missing = { error: 'Expected the name of the map to create as "map"' };

    it.each([
      ["no body", undefined],
      ["an empty body", {}],
      ["an empty name", { map: "" }],
      ["a number", { map: 3 }],
      ["a list", { map: ["the-circle"] }],
      ["null", { map: null }],
    ])("is refused with 400 for %s", async (_name, body) => {
      const { service, asked } = createStubNewMapService();
      const call = request(createApp(service, startObjects())).post("/map");
      const res = await (body === undefined ? call : call.send(body));
      expect(res.status).toBe(400);
      expect(res.body).toEqual(missing);
      expect(asked).toEqual([]);
    });
  });
});
