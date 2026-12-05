import { Router, type Request, type Response } from "express";
import type { ActionInput, ActionPlan, ActionResult, ActionRoute, ActionRouteChain, ActionRouteValue, ActionRouteValueEntry, ActionService, ObjectInput, ObjectService } from "@tac-tics/api";
import { isNonEmptyString } from "../validators";

/**
 * Mount this router at the route of an action. Its arguments are the sections of the path after it, in order, of which the
 * optional ones can be left off the end, holding no sections, and its input is built on the name of the action and the objects
 * of the path, from `res.locals`. The action service carries the action out with the handler of its name.
 *
 * - `GET /<arguments>` previews the action, if it can be carried out, and returns its result, which holds the
 *   name of the action. It changes nothing. With arguments that have candidates left off the end, it returns the
 *   result of every candidate that can be carried out.
 * - `POST /<arguments>` carries the action out and returns its result. The handler of the action saves what it
 *   changes. An action with a `chain` then carries each action of it out, in order, and returns the results of the
 *   action and of each action of the chain carried out, in order.
 *
 * An action with a `move` is planned on the objects the preview of its move gives it, and both are planned before either is
 * carried out: a `GET` previews both, a `POST` carries out the move, then the action, and each returns both results under
 * `move` and `action`, in place of the result of the action alone.
 */
export function actionRouter<I extends ObjectInput, J extends ActionInput & I, P extends ActionPlan, R extends ActionResult>(
  objectService: ObjectService,
  actionService: ActionService,
  action: ActionRoute<I, J, R>,
): Router {
  type ActionPlans = { move: ActionPlan | undefined; action: P };
  type ActionResults = { move: ActionResult | undefined; action: R };

  const router = Router({ mergeParams: true });
  const count = action.arguments.length;
  const required = action.arguments.reduce((given, { optional }, index) => (optional ? given : index + 1), 0);

  for (let given = 0; given <= count; given++) {
    const path = getPathOfArguments(given);

    router.get(path, (req, res) => {
      const input = getInputFromLocals(res.locals);
      const values = getArguments(req, res, input, given);
      if (!values) {
        return;
      }
      if (action.arguments.slice(given, required).some(({ resolveAll }) => !resolveAll)) {
        res.status(400).json({ error: `Action ${action.name} is missing an argument` });
        return;
      }
      if (given < required) {
        res.json(getActionPreviews(input, values, given));
        return;
      }
      const plans = getActionPlans(input, [...values, ...getEmptyValues(given)]);
      if (!plans) {
        res.status(404).json({ error: `Action ${action.name} cannot be carried out` });
        return;
      }
      res.json(getBodyFromResults(previewActionPlans(plans)));
    });

    router.post(path, (req, res) => {
      const input = getInputFromLocals(res.locals);
      const values = getArguments(req, res, input, given);
      if (!values) {
        return;
      }
      if (given < required) {
        res.status(400).json({ error: `Action ${action.name} is missing an argument` });
        return;
      }
      const plans = getActionPlans(input, [...values, ...getEmptyValues(given)]);
      if (!plans) {
        res.status(409).json({ error: `Action ${action.name} cannot be carried out` });
        return;
      }
      const results = executeActionPlans(plans);
      const body = getBodyFromResults(results);
      res.json(action.chain ? [body, ...executeChain(action.chain, results.action)] : body);
    });
  }

  function getPathOfArguments(given: number): string {
    return `/${action.arguments.slice(0, given).map(({ key, many }) => `${many ? "*" : ":"}${key}`).join("/")}`;
  }

  function getInputFromLocals(locals: Record<string, any>): I {
    return locals as I;
  }

  function getArguments(req: Request, res: Response, input: I, given: number): ActionRouteValueEntry<any>[] | undefined {
    const values: ActionRouteValueEntry<any>[] = [];
    for (const { key, many, resolve } of action.arguments.slice(0, given)) {
      const raw: string | string[] = (req.params as Record<string, string | string[]>)[key];
      const sections = Array.isArray(raw) ? raw : [raw];
      if (!sections.every(isNonEmptyString)) {
        res.status(400).json({ error: `Action ${action.name} is missing an argument` });
        return undefined;
      }
      const resolved: ActionRouteValue[] = [];
      for (const section of sections) {
        const value = resolve(objectService, input, section);
        if (value === undefined) {
          res.status(404).json({ error: `${section} not found` });
          return undefined;
        }
        resolved.push(value);
      }
      values.push({ key, value: many ? resolved : resolved[0] });
    }
    return values;
  }

  function getActionPreviews(input: I, values: ActionRouteValueEntry<any>[], given: number): (R | ActionResults)[] {
    const combinations = action.arguments.slice(given, required).reduce<ActionRouteValueEntry<any>[][]>(
      (partial, { key, many, resolveAll }) => partial.flatMap((combination) => resolveAll!(objectService, input).map((value) => [...combination, { key, value: many ? [value] : value }])),
      [values],
    );
    return combinations.flatMap((combination) => {
      const plans = getActionPlans(input, [...combination, ...getEmptyValues(required)]);
      return plans ? [getBodyFromResults(previewActionPlans(plans))] : [];
    });
  }

  function getEmptyValues(given: number): ActionRouteValueEntry<any>[] {
    return action.arguments.slice(given).map(({ key }) => ({ key, value: [] }));
  }

  function getActionPlans(input: I, values: ActionRouteValueEntry<any>[]): ActionPlans | undefined {
    const moveInput = action.move?.buildInput(objectService, input, values);
    if (!action.move || !moveInput) {
      const plan = getActionPlan(input, values);
      return plan && { move: undefined, action: plan };
    }
    const move = actionService.plan<ActionInput, ActionPlan>(moveInput);
    const moved = move && action.move.buildObjectInput(input, actionService.preview<ActionPlan, ActionResult>(move));
    const plan = moved && getActionPlan(moved, values);
    return plan && { move, action: plan };
  }

  function getActionPlan(input: I, values: ActionRouteValueEntry<any>[]): P | undefined {
    const built = action.buildInput(objectService, action.name, input, values);
    return built && actionService.plan<J, P>(built);
  }

  function previewActionPlans({ move, action: plan }: ActionPlans): ActionResults {
    return { move: move && actionService.preview<ActionPlan, ActionResult>(move), action: actionService.preview<P, R>(plan) };
  }

  function getBodyFromResults(results: ActionResults): R | ActionResults {
    return action.move ? results : results.action;
  }

  function executeActionPlans({ move, action: plan }: ActionPlans): ActionResults {
    return { move: move && actionService.execute<ActionPlan, ActionResult>(move), action: actionService.execute<P, R>(plan) };
  }

  function executeChain(chain: ActionRouteChain<R>[], result: R): ActionResult[] {
    return chain.flatMap((link) => {
      const input = link.buildInput(objectService, result);
      const plan = input && actionService.plan<ActionInput, ActionPlan>(input);
      return plan ? [actionService.execute<ActionPlan, ActionResult>(plan)] : [];
    });
  }

  return router;
}
