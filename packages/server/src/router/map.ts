import { Router, json, type Request, type Response } from "express";
import {
  type ActionService,
  type MapObject,
  type NewMapActionInput,
  type NewMapActionOutput,
  type NewMapActionPlan,
  type NewMapActionResult,
  type ObjectService,
  Scope,
} from "@tac-tics/api";
import { NEW_MAP_ACTION, isNonEmptyString } from "@tac-tics/app";

/**
 * Mount this router under `/map`. The map is of the map definition named by the `map` of the JSON body; there is only one
 * map per map definition, so the new-map service gives back the map that already exists for it, if there is one.
 *
 * - `POST /` creates the map, with its static terrain, unless it already exists, and returns it, loaded by the id the new-map service gives. The new-map service saves what it creates.
 */
export function newMapRouter(
  newMapService: ActionService<NewMapActionInput, NewMapActionPlan, NewMapActionResult, NewMapActionOutput>,
  objectService: ObjectService,
): Router {
  const router = Router();
  router.use(json());

  function getNewMapFromRequest(req: Request, res: Response): NewMapActionInput | undefined {
    const name = req.body?.map;
    if (!isNonEmptyString(name)) {
      res.status(400).json({ error: 'Expected the name of the map to create as "map"' });
      return undefined;
    }

    return { definition: NEW_MAP_ACTION, target: { scope: Scope.Map, name } };
  }

  router.post("/", (req, res) => {
    const input = getNewMapFromRequest(req, res);
    if (!input) {
      return;
    }
    const newMap = newMapService.plan(input);
    if (!newMap) {
      res.status(409).json({ error: `Map ${input.target.name} cannot be created` });
      return;
    }
    const output = newMapService.execute(newMap);
    res.json(objectService.load<MapObject>(Scope.Map, { id: output.map.identifier.id }));
  });

  return router;
}
