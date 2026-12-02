import { Router } from "express";
import type { DefinitionService } from "@tac-tics/api";

/**
 * Mount this router at `/definition`. The definitions are the rules of the game, which never change, so it only lets
 * a `GET` at them, and it only knows the scopes it is given.
 *
 * - `GET /` lists every scope there are definitions of.
 * - `GET /:scope` lists every definition of the scope, in the order of its definition file.
 * - `GET /:scope/:name` returns the definition of that name in the scope.
 */
export function definitionRouter(definitionService: DefinitionService, scopes: string[]): Router {
  const router = Router();

  router.param("scope", (_req, res, next, scope: string) => {
    if (!scopes.includes(scope)) {
      res.status(404).json({ error: `Scope ${scope} not found` });
      return;
    }
    next();
  });

  router.get("/", (_req, res) => {
    res.json(scopes);
  });

  router.get("/:scope", (req, res) => {
    res.json([...definitionService.loadAll(req.params.scope).values()]);
  });

  router.get("/:scope/:name", (req, res) => {
    const { scope, name } = req.params;
    const definition = definitionService.get({ scope, name });
    if (!definition) {
      res.status(404).json({ error: `Definition ${name} not found in scope ${scope}` });
      return;
    }
    res.json(definition);
  });

  return router;
}
