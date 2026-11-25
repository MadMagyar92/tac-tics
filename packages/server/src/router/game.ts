import { Router, json, type Request, type Response } from "express";
import {
  type ActionService,
  type DeployActionInput,
  type DeployActionOutput,
  type DeployActionPlan,
  type DeployActionResult,
  type EndTurnActionInput,
  type EndTurnActionOutput,
  type EndTurnActionPlan,
  type EndTurnActionResult,
  type GameObject,
  type NewGameActionInput,
  type NewGameActionOutput,
  type NewGameActionPlan,
  type NewGameActionResult,
  type ObjectService,
  type OutpostObject,
  Scope,
  type UnitObject,
} from "@tac-tics/api";
import { DEPLOY_ACTION, END_TURN_ACTION, NEW_GAME_ACTION, isNonEmptyString } from "@tac-tics/app";

/**
 * Mount this router before any router under `/game/:gameId/...`: it loads the game into
 * `res.locals.game` (or responds 404) and then passes the request on.
 */
export function gameRouter(objectService: ObjectService): Router {
  const router = Router();

  router.param("gameId", (_req, res, next, gameId: string) => {
    const game = objectService.load<GameObject>(Scope.Game, { id: gameId });
    if (!game) {
      res.status(404).json({ error: `Game ${gameId} not found` });
      return;
    }
    res.locals.game = game;
    next();
  });

  router.get("/", (_req, res) => {
    res.json([...objectService.loadAll<GameObject>(Scope.Game).values()]);
  });

  router.use("/:gameId", (_req, _res, next) => next());

  router.get("/:gameId", (_req, res) => {
    res.json(res.locals.game);
  });

  return router;
}

/**
 * Mount this router under `/game`, beside `gameRouter`. The game is of the game definition named by the `game` of the JSON
 * body, on the map of the `mapId` of the body; the new-game service creates it with the players, outposts and units of the map.
 *
 * - `POST /` creates the game and returns it, loaded by the id the new-game service gives. The new-game service saves what it creates.
 */
export function newGameRouter(
  newGameService: ActionService<NewGameActionInput, NewGameActionPlan, NewGameActionResult, NewGameActionOutput>,
  objectService: ObjectService,
): Router {
  const router = Router();
  router.use(json());

  function getNewGameFromRequest(req: Request, res: Response): NewGameActionInput | undefined {
    const name = req.body?.game;
    if (!isNonEmptyString(name)) {
      res.status(400).json({ error: 'Expected the name of the game to create as "game"' });
      return undefined;
    }
    const mapId = req.body?.mapId;
    if (!isNonEmptyString(mapId)) {
      res.status(400).json({ error: 'Expected the id of the map of the game as "mapId"' });
      return undefined;
    }

    return { definition: NEW_GAME_ACTION, target: { scope: Scope.Game, name }, mapId };
  }

  router.post("/", (req, res) => {
    const input = getNewGameFromRequest(req, res);
    if (!input) {
      return;
    }
    const newGame = newGameService.plan(input);
    if (!newGame) {
      res.status(409).json({ error: `Game ${input.target.name} cannot be created on map ${input.mapId}` });
      return;
    }
    const output = newGameService.execute(newGame);
    res.json(objectService.load<GameObject>(Scope.Game, { id: output.game.identifier.id }));
  });

  return router;
}

/**
 * Mount this router under `/game/:gameId/deploy`, after `gameRouter`. It loads the outpost of `/:outpostId` into
 * `res.locals.outpost`. The kind of unit is the `unit` of the JSON body, or of the query string for a `GET`; the deploy
 * service deploys it for the player whose turn it is.
 *
 * - `GET /:outpostId` previews the deploy of the unit on that outpost, if it can be done, and returns the objects it would change. It changes nothing.
 * - `POST /:outpostId` deploys the unit and returns the new unit, loaded by the id the deploy service gives. The deploy service saves what it changes.
 */
export function deployRouter(
  deployService: ActionService<DeployActionInput, DeployActionPlan, DeployActionResult, DeployActionOutput>,
  objectService: ObjectService,
): Router {
  const router = Router({ mergeParams: true });
  router.use(json());

  function getDeployFromRequest(req: Request, res: Response): DeployActionInput | undefined {
    const name = req.method === "GET" ? req.query.unit : req.body?.unit;
    if (!isNonEmptyString(name)) {
      res.status(400).json({ error: 'Expected the name of the unit to deploy as "unit"' });
      return undefined;
    }

    const { game, outpost } = res.locals;
    return { definition: DEPLOY_ACTION, game, outpost, target: { scope: Scope.Unit, name } };
  }

  router.param("outpostId", (req, res, next, outpostId: string) => {
    const { gameId } = req.params as unknown as { gameId: string };
    const outpost = objectService.load<OutpostObject>(Scope.Outpost, { id: outpostId, gameId });
    if (!outpost) {
      res.status(404).json({ error: `Outpost ${outpostId} not found in game ${gameId}` });
      return;
    }
    res.locals.outpost = outpost;
    next();
  });

  router.get<{ gameId: string; outpostId: string }>("/:outpostId", (req, res) => {
    const input = getDeployFromRequest(req, res);
    if (!input) {
      return;
    }
    const deploy = deployService.plan(input);
    if (!deploy) {
      res.status(404).json({ error: `Unit ${input.target.name} cannot be deployed on outpost ${req.params.outpostId}` });
      return;
    }
    res.json(deployService.preview(deploy));
  });

  router.post<{ gameId: string; outpostId: string }>("/:outpostId", (req, res) => {
    const input = getDeployFromRequest(req, res);
    if (!input) {
      return;
    }
    const deploy = deployService.plan(input);
    if (!deploy) {
      res.status(409).json({ error: `Unit ${input.target.name} cannot be deployed on outpost ${req.params.outpostId}` });
      return;
    }
    const output = deployService.execute(deploy);
    res.json(objectService.load<UnitObject>(Scope.Unit, { id: output.unit.identifier.id, gameId: input.game.identifier.id }));
  });

  return router;
}

/**
 * Mount this router under `/game/:gameId/end-turn`, after `gameRouter`. The end-turn service hands the turn to the
 * next player of the game.
 *
 * - `GET /` previews the end of the turn, if it can be done, and returns the objects it would change. It changes nothing.
 * - `POST /` ends the turn and returns its output. The end-turn service saves what it changes.
 */
export function endTurnRouter(endTurnService: ActionService<EndTurnActionInput, EndTurnActionPlan, EndTurnActionResult, EndTurnActionOutput>): Router {
  const router = Router({ mergeParams: true });

  const getEndTurnFromRequest = (res: Response) => endTurnService.plan({ definition: END_TURN_ACTION, game: res.locals.game });

  router.get<{ gameId: string }>("/", (req, res) => {
    const endTurn = getEndTurnFromRequest(res);
    if (!endTurn) {
      res.status(404).json({ error: `The turn of game ${req.params.gameId} cannot be ended` });
      return;
    }
    res.json(endTurnService.preview(endTurn));
  });

  router.post<{ gameId: string }>("/", (req, res) => {
    const endTurn = getEndTurnFromRequest(res);
    if (!endTurn) {
      res.status(409).json({ error: `The turn of game ${req.params.gameId} cannot be ended` });
      return;
    }
    res.json(endTurnService.execute(endTurn));
  });

  return router;
}
