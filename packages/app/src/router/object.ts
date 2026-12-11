import { Router, type Response } from "express";
import type { ActionInput, ActionResult, ActionRoute, ActionService, BaseObject, Id, ObjectInput, ObjectRoute, ObjectService, PassiveRoute } from "@tac-tics/api";
import { actionRouter } from "./action";

/**
 * Mount this router at `/<scope>` of a route, or under the route of the object its objects belong to. It loads the
 * object of `/:<scope>Id` into `res.locals[scope]` (or responds 404), and mounts the routes of its children under that
 * object, and the routes of the actions of its scope under `/:<scope>Id/action`.
 *
 * - `GET /` lists the objects of the scope that belong to the object of the path, or every object of the scope for a route that is no child.
 * - `GET /:<scope>Id` returns the object of that id.
 */
export function objectRouter(
  objectService: ObjectService,
  route: ObjectRoute,
  actionService: ActionService,
  actions: ActionRoute<ObjectInput, ActionInput, ActionResult>[],
  passives: PassiveRoute<ActionResult>[],
  parent?: ObjectRoute,
): Router {
  const router = Router({ mergeParams: true });
  const objectIdParam = `${route.scope}Id`;

  router.param(objectIdParam, (_req, res, next, id: string) => {
    const object = objectService.load(route.scope, { id, ...getReferenceFromParent(res) });
    if (!object) {
      res.status(404).json({ error: getErrorMessage(res, id) });
      return;
    }
    res.locals[route.scope] = object;
    next();
  });

  router.get("/", (_req, res) => {
    res.json(getAllFromParent(getReferenceFromParent(res)));
  });

  router.get(`/:${objectIdParam}`, (_req, res) => {
    res.json(res.locals[route.scope]);
  });

  for (const child of route.children) {
    router.use(`/:${objectIdParam}/${child.scope}`, objectRouter(objectService, child, actionService, actions, passives, route));
  }
  for (const action of actions.filter(({ scope }) => scope === route.scope)) {
    router.use(`/:${objectIdParam}/action/${action.name}`, actionRouter(objectService, actionService, action, passives));
  }

  function getReferenceFromParent(res: Response): Record<string, string> {
    if (!parent) {
      return {};
    }
    const { id, ...reference }: Record<string, string> = res.locals[parent.scope].identifier;
    return { ...reference, [`${parent.scope}Id`]: id };
  }

  function getErrorMessage(res: Response, id: string): string {
    const name = `${route.scope[0].toUpperCase()}${route.scope.slice(1)} ${id} not found`;
    return parent ? `${name} in ${parent.scope} ${res.locals[parent.scope].identifier.id}` : name;
  }

  function getAllFromParent(reference: Record<string, string>): BaseObject<Id>[] {
    const objects = reference.gameId === undefined ? objectService.loadAll(route.scope) : objectService.loadAllFromGame(route.scope, reference.gameId);
    return [...objects.values()].filter(({ identifier }) => Object.entries(reference).every(([field, value]) => (identifier as Record<string, unknown>)[field] === value));
  }

  return router;
}
