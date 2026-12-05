import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type {
  ActionHandler,
  ActionInput,
  ActionPlan,
  ActionResult,
  ActionRoute,
  ActionRouteArgument,
  ActionRouteChain,
  ActionRouteMove,
  ActionRouteValueEntry,
  ActionService,
  BaseObject,
  DefinitionKey,
  Id,
  ObjectInput,
  ObjectService,
} from "@tac-tics/api";
import { actionRouter } from "../action";

/** The objects of the path of a game, as the stand-in for its route puts them in `res.locals`. */
type GameObjectInput = ObjectInput & { game: BaseObject<Id> };

const act = "act";

/** The targets the stub arguments can resolve: a, b and c, in that order. */
const known = new Map<string, BaseObject<Id>>(["a", "b", "c"].map((id) => [id, { identifier: { id }, definition: { scope: "unit", name: "tank" } }]));

/** An argument of the key `key` of the targets in `known`, which lists them all as its candidates unless `listable` is false. */
const targetOf = (key: string, listable = true): ActionRouteArgument<GameObjectInput, BaseObject<Id>> => ({
  key,
  resolve: (_objectService, _input, id) => known.get(id),
  resolveAll: listable ? () => [...known.values()] : undefined,
});

/** An argument of the key `key` of any text, which it resolves to the definition of that name in the scope `key`, and which has no candidates. */
const textOf = (key: string): ActionRouteArgument<ObjectInput, DefinitionKey> => ({ key, resolve: (_objectService, _input, name) => ({ scope: key, name }) });

/** The value of the key `key` of the target `id` of `known`. */
const targetValueOf = (key: string, id: string): ActionRouteValueEntry<BaseObject<Id>> => ({ key, value: known.get(id)! });

/** The values of the path `/fast/a`: the definition of the mode fast and the target a. */
const fastA: ActionRouteValueEntry<any>[] = [{ key: "mode", value: { scope: "mode", name: "fast" } }, targetValueOf("target", "a")];

type Options = {
  name?: string;
  args?: ActionRouteArgument<GameObjectInput, any>[];
  accepts?: (input: any) => boolean;
  builds?: (values: ActionRouteValueEntry<any>[]) => boolean;
  committed?: ActionResult[];
};

/**
 * The route of the action `name`, `act` by default, on a game, with the arguments `args`, and the handler of the action, which plans the
 * inputs `accepts` says, as the input with `planned`, and previews a plan as the result `{ name, previewed: plan }`.
 * Its input is the input of its route with the values, in order, unless `builds` says it cannot be built. It remembers every input planned,
 * every plan previewed and every result committed, in `committed` when it is given, so that routes can share it.
 */
function createRoute({ name = act, args = [textOf("mode"), targetOf("target")], accepts = () => true, builds = () => true, committed = [] }: Options = {}) {
  const planned: ActionInput[] = [];
  const previewed: ActionPlan[] = [];
  const handler: ActionHandler<ActionInput & GameObjectInput, ActionPlan, ActionResult> = {
    accept: (other) => other === name,
    plan(input) {
      planned.push(input);
      return accepts(input) ? { ...input, planned: true } : undefined;
    },
    preview(plan) {
      previewed.push(plan);
      return { name, previewed: plan };
    },
    commit(result) {
      committed.push(result);
      return true;
    },
    execute(plan) {
      const result = handler.preview(plan);
      handler.commit(result);
      return result;
    },
  };
  const route: ActionRoute<GameObjectInput, ActionInput & GameObjectInput, ActionResult> = {
    name,
    scope: "game",
    arguments: args,
    buildInput: (_objectService, name, input, values) => (builds(values) ? { name, ...input, values } : undefined),
  };
  return { route, handler, planned, previewed, committed };
}

/** An action service that hands each call to the first of `handlers` that accepts the name of the action, and throws for any other. */
function createService(handlers: ActionHandler<ActionInput & GameObjectInput, ActionPlan, ActionResult>[]): ActionService {
  const getHandlerFromName = (name: string): ActionHandler<ActionInput & GameObjectInput, ActionPlan, ActionResult> => {
    const handler = handlers.find((handler) => handler.accept(name));
    if (!handler) {
      throw new Error(`No action handler accepts the action "${name}"`);
    }
    return handler;
  };
  return {
    plan<I extends ActionInput, P extends ActionPlan>(input: I) {
      return getHandlerFromName(input.name).plan(input as ActionInput as ActionInput & GameObjectInput) as P | undefined;
    },
    preview<P extends ActionPlan, R extends ActionResult>(plan: P) {
      return getHandlerFromName(plan.name).preview(plan) as R;
    },
    commit<R extends ActionResult>(result: R) {
      return getHandlerFromName(result.name).commit(result);
    },
    execute<P extends ActionPlan, R extends ActionResult>(plan: P) {
      return getHandlerFromName(plan.name).execute(plan) as R;
    },
  };
}

/**
 * Stands in for the route of a game: it puts the game of the path in `res.locals`, then hands over to the action router, on an action
 * service of `handlers`.
 */
function createApp(route: ActionRoute<ObjectInput, ActionInput, ActionResult>, ...handlers: ActionHandler<ActionInput & GameObjectInput, ActionPlan, ActionResult>[]) {
  return express().use(
    "/game/:gameId/act",
    (req, res, next) => {
      res.locals.game = { identifier: { id: (req.params as Record<string, string>).gameId } };
      next();
    },
    actionRouter({} as ObjectService, createService(handlers), route),
  );
}

const game = { identifier: { id: "g1" } };

describe("actionRouter", () => {
  describe("GET", () => {
    it("previews the action of the arguments in the sections of the path, in order, and gives its result, committing nothing", async () => {
      const { route, handler, planned, committed } = createRoute();

      const res = await request(createApp(route, handler)).get("/game/g1/act/fast/a");

      expect(res.status).toBe(200);
      const plan = { name: act, game, values: fastA, planned: true };
      expect(res.body).toEqual({ name: act, previewed: plan });
      expect(planned).toEqual([{ name: act, game, values: fastA }]);
      expect(committed).toEqual([]);
    });

    it("previews an action of no arguments at the route itself", async () => {
      const { route, handler } = createRoute({ args: [] });
      expect((await request(createApp(route, handler)).get("/game/g1/act")).body.previewed.values).toEqual([]);
    });

    it("returns 404 when the action cannot be planned, and previews nothing", async () => {
      const { route, handler, previewed } = createRoute({ accepts: () => false });
      const res = await request(createApp(route, handler)).get("/game/g1/act/fast/a");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Action act cannot be carried out" });
      expect(previewed).toEqual([]);
    });

    it("returns 404 when the input of the action cannot be built, and plans nothing", async () => {
      const { route, handler, planned } = createRoute({ builds: () => false });
      expect((await request(createApp(route, handler)).get("/game/g1/act/fast/a")).status).toBe(404);
      expect(planned).toEqual([]);
    });

    it("returns 404 for more sections than the action has arguments", async () => {
      const { route, handler, planned } = createRoute();
      expect((await request(createApp(route, handler)).get("/game/g1/act/fast/a/b")).status).toBe(404);
      expect(planned).toEqual([]);
    });

    describe("arguments left off the end", () => {
      it("are refused with 400 when one has no candidates", async () => {
        const { route, handler, planned } = createRoute();
        const res = await request(createApp(route, handler)).get("/game/g1/act");
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: "Action act is missing an argument" });
        expect(planned).toEqual([]);
      });

      it("list the result of each of their candidates that can be planned, in order, with the arguments given", async () => {
        const { route, handler, committed } = createRoute({ accepts: ({ values }) => values[1].value.identifier.id !== "b" });

        const res = await request(createApp(route, handler)).get("/game/g1/act/fast");

        expect(res.status).toBe(200);
        expect(res.body.map(({ previewed }: any) => previewed.values)).toEqual([fastA, [fastA[0], targetValueOf("target", "c")]]);
        expect(res.body[0].name).toBe(act);
        expect(committed).toEqual([]);
      });

      it("list every combination of the candidates of several, the first argument first", async () => {
        const { route, handler } = createRoute({ args: [targetOf("target"), targetOf("other")], accepts: ({ values: [target, other] }) => target.value.identifier.id !== other.value.identifier.id });
        const res = await request(createApp(route, handler)).get("/game/g1/act");
        expect(res.body.map(({ previewed }: any) => previewed.values.map(({ value }: any) => value.identifier.id).join(""))).toEqual(["ab", "ac", "ba", "bc", "ca", "cb"]);
      });

      it("list the candidates of the last, when the first is given", async () => {
        const { route, handler } = createRoute({ args: [targetOf("target"), targetOf("other")] });
        const res = await request(createApp(route, handler)).get("/game/g1/act/c");
        expect(res.body.map(({ previewed }: any) => previewed.values.map(({ value }: any) => value.identifier.id).join(""))).toEqual(["ca", "cb", "cc"]);
      });

      it("list nothing when no candidate can be planned", async () => {
        const { route, handler } = createRoute({ accepts: () => false });
        const res = await request(createApp(route, handler)).get("/game/g1/act/fast");
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
      });

      it("are refused with 400 when a later one has no candidates", async () => {
        const { route, handler } = createRoute({ args: [targetOf("target"), targetOf("other", false)] });
        const res = await request(createApp(route, handler)).get("/game/g1/act");
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: "Action act is missing an argument" });
      });
    });
  });

  describe("POST", () => {
    it("carries the action out: it previews the plan and commits the result once, and gives the committed result", async () => {
      const { route, handler, previewed, committed } = createRoute();

      const res = await request(createApp(route, handler)).post("/game/g1/act/fast/a");

      expect(res.status).toBe(200);
      const plan = { name: act, game, values: fastA, planned: true };
      expect(res.body).toEqual({ name: act, previewed: plan });
      expect(previewed).toEqual([plan]);
      expect(committed).toEqual([{ name: act, previewed: plan }]);
    });

    it("returns 409 when the action cannot be planned, and commits nothing", async () => {
      const { route, handler, committed } = createRoute({ accepts: () => false });
      const res = await request(createApp(route, handler)).post("/game/g1/act/fast/a");
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "Action act cannot be carried out" });
      expect(committed).toEqual([]);
    });

    it("is refused with 400 for an argument left off, even one with candidates: it lists nothing", async () => {
      const { route, handler, planned } = createRoute();
      const res = await request(createApp(route, handler)).post("/game/g1/act/fast");
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Action act is missing an argument" });
      expect(planned).toEqual([]);
    });

    it("reads the arguments from the path, not from a query or a body", async () => {
      const { route, handler, planned } = createRoute();
      expect((await request(createApp(route, handler)).post("/game/g1/act?mode=fast&target=a").send({ mode: "fast", target: "a" })).status).toBe(400);
      expect(planned).toEqual([]);
    });
  });

  describe("an action with a chain", () => {
    /** An action of a chain, of the name of the route `follower`, whose input holds the result of `act`, unless `builds` is false. */
    const chainOf = (follower: ReturnType<typeof createRoute>, builds = true): ActionRouteChain<ActionResult> => ({
      buildInput: (_objectService, result) => (builds ? { name: follower.route.name, after: result } : undefined),
    });

    const plan = { name: act, game, values: fastA, planned: true };
    const result = { name: act, previewed: plan };
    /** The result of the action of the chain named `name`. */
    const resultOf = (name: string) => {
      return { name, previewed: { name, after: result, planned: true } };
    };

    it("carries the action of the chain out on a POST, right after the action, with the input it builds from the result of the action, and gives both results, in order", async () => {
      const first = createRoute();
      const second = createRoute({ name: "second" });

      const res = await request(createApp({ ...first.route, chain: [chainOf(second)] }, first.handler, second.handler)).post("/game/g1/act/fast/a");

      expect(res.status).toBe(200);
      expect(res.body).toEqual([result, resultOf("second")]);
      expect(first.committed).toEqual([result]);
      expect(second.committed).toEqual([resultOf("second")]);
    });

    it("carries out each action of the chain in order, each planned only once the one before it is carried out, with the input it builds from the result of the action", async () => {
      const first = createRoute();
      const second = createRoute({ name: "second" });
      const third = createRoute({ name: "third", accepts: () => second.committed.length === 1 });

      const res = await request(createApp({ ...first.route, chain: [chainOf(second), chainOf(third)] }, first.handler, second.handler, third.handler)).post("/game/g1/act/fast/a");

      expect(res.body).toEqual([result, resultOf("second"), resultOf("third")]);
    });

    it.each([
      ["cannot be planned", false, true],
      ["has an input that cannot be built", true, false],
    ])("skips an action of the chain that %s, commits nothing of it, and carries out the actions after it", async (_why, accepts, builds) => {
      const first = createRoute();
      const second = createRoute({ name: "second", accepts: () => accepts });
      const third = createRoute({ name: "third" });

      const res = await request(createApp({ ...first.route, chain: [chainOf(second, builds), chainOf(third)] }, first.handler, second.handler, third.handler)).post("/game/g1/act/fast/a");

      expect(res.status).toBe(200);
      expect(res.body).toEqual([result, resultOf("third")]);
      expect(first.committed).toEqual([result]);
      expect(second.committed).toEqual([]);
    });

    it("previews only the action on a GET, and plans nothing of the chain", async () => {
      const first = createRoute();
      const second = createRoute({ name: "second" });

      const res = await request(createApp({ ...first.route, chain: [chainOf(second)] }, first.handler, second.handler)).get("/game/g1/act/fast/a");

      expect(res.body).toEqual(result);
      expect(second.planned).toEqual([]);
    });

    it("carries nothing of the chain out when the action cannot be carried out", async () => {
      const first = createRoute({ accepts: () => false });
      const second = createRoute({ name: "second" });

      expect((await request(createApp({ ...first.route, chain: [chainOf(second)] }, first.handler, second.handler)).post("/game/g1/act/fast/a")).status).toBe(409);
      expect(second.planned).toEqual([]);
    });
  });

  describe("an action with a move", () => {
    /**
     * The move of the route `mover`, whose input holds the values of the action, unless `builds` is false, and which gives the action its game
     * with the result of the move as `moved`, unless `gives` is false.
     */
    const moveOf = (mover: ReturnType<typeof createRoute>, builds = true, gives = true): ActionRouteMove<GameObjectInput, ActionResult> => ({
      buildInput: (_objectService, input, values) => (builds ? { name: mover.route.name, ...input, values } : undefined),
      buildObjectInput: (input, moved) => (gives ? { ...input, game: { ...input.game, moved } as BaseObject<Id> } : undefined),
    });

    const moveResult = { name: "move", previewed: { name: "move", game, values: fastA, planned: true } };
    const plan = { name: act, game: { ...game, moved: moveResult }, values: fastA, planned: true };
    const result = { name: act, previewed: plan };

    it("previews the move on a GET, then the action on the objects the preview of the move gives it, gives both results, and commits nothing", async () => {
      const committed: ActionResult[] = [];
      const move = createRoute({ name: "move", committed });
      const { route, handler, planned } = createRoute({ committed });

      const res = await request(createApp({ ...route, move: moveOf(move) }, handler, move.handler)).get("/game/g1/act/fast/a");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ move: moveResult, action: result });
      expect(planned).toEqual([{ name: act, game: { ...game, moved: moveResult }, values: fastA }]);
      expect(committed).toEqual([]);
    });

    it("carries out the move on a POST, then the action, both planned before either is carried out, and gives both results", async () => {
      const committed: ActionResult[] = [];
      const move = createRoute({ name: "move", committed });
      const { route, handler } = createRoute({ committed, accepts: () => committed.length === 0 });

      const res = await request(createApp({ ...route, move: moveOf(move) }, handler, move.handler)).post("/game/g1/act/fast/a");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ move: moveResult, action: result });
      expect(committed).toEqual([moveResult, result]);
    });

    it.each(["get", "post"] as const)("skips the move on a %s when its input cannot be built, and carries the action out on the objects of its route alone", async (method) => {
      const move = createRoute({ name: "move" });
      const { route, handler } = createRoute();

      const res = await request(createApp({ ...route, move: moveOf(move, false) }, handler, move.handler))[method]("/game/g1/act/fast/a");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ action: { name: act, previewed: { name: act, game, values: fastA, planned: true } } });
      expect(move.planned).toEqual([]);
    });

    it.each([
      ["the move cannot be planned", false, true, true],
      ["the move gives the action no objects", true, false, true],
      ["the action cannot be planned after the move", true, true, false],
    ])("carries nothing out when %s: a GET is a 404, and a POST a 409", async (_why, moves, gives, acts) => {
      const committed: ActionResult[] = [];
      const move = createRoute({ name: "move", committed, accepts: () => moves });
      const { route, handler, planned } = createRoute({ committed, accepts: () => acts });
      const app = createApp({ ...route, move: moveOf(move, true, gives) }, handler, move.handler);

      expect((await request(app).get("/game/g1/act/fast/a")).status).toBe(404);
      expect((await request(app).post("/game/g1/act/fast/a")).status).toBe(409);
      expect(planned).toHaveLength(moves && gives ? 2 : 0);
      expect(committed).toEqual([]);
    });

    it("lists each candidate with its own move, both results together", async () => {
      const move = createRoute({ name: "move" });
      const { route, handler } = createRoute();

      const res = await request(createApp({ ...route, move: moveOf(move) }, handler, move.handler)).get("/game/g1/act/fast");

      const idsOf = ({ previewed }: any) => previewed.values[1].value.identifier.id;
      expect(res.body.map(({ move, action }: any) => [idsOf(move), idsOf(action)])).toEqual([["a", "a"], ["b", "b"], ["c", "c"]]);
    });

    it("follows both with the chain of the action, built from the result of the action, not of the move", async () => {
      const move = createRoute({ name: "move" });
      const { route, handler } = createRoute();
      const second = createRoute({ name: "second" });
      const chain: ActionRouteChain<ActionResult> = { buildInput: (_objectService, after) => ({ name: second.route.name, after }) };

      const res = await request(createApp({ ...route, move: moveOf(move), chain: [chain] }, handler, move.handler, second.handler)).post("/game/g1/act/fast/a");

      expect(res.body).toEqual([{ move: moveResult, action: result }, { name: "second", previewed: { name: "second", after: result, planned: true } }]);
    });
  });

  describe("the values of the arguments", () => {
    it.each(["get", "post"] as const)("are resolved before anything is planned: on a %s, a value that resolves to nothing is a 404", async (method) => {
      const { route, handler, planned } = createRoute();
      const res = await request(createApp(route, handler))[method]("/game/g1/act/fast/z");
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "z not found" });
      expect(planned).toEqual([]);
    });

    it("are taken as the path gives them, decoded", async () => {
      const { route, handler } = createRoute({ args: [textOf("mode")] });
      expect((await request(createApp(route, handler)).get("/game/g1/act/very%20fast")).body.previewed.values).toEqual([{ key: "mode", value: { scope: "mode", name: "very fast" } }]);
    });

    describe("of an argument of many values", () => {
      const many = () => createRoute({ args: [textOf("mode"), { ...targetOf("targets"), many: true }] });
      /** The one value of the key `targets` of the targets `ids` of `known`, in order. */
      const targetsValueOf = (...ids: string[]): ActionRouteValueEntry<BaseObject<Id>[]> => ({ key: "targets", value: ids.map((id) => known.get(id)!) });

      it("are every section left of the path, each resolved, in order, as the one value of the key of the argument", async () => {
        const { route, handler } = many();
        const res = await request(createApp(route, handler)).post("/game/g1/act/fast/c/a/b");
        expect(res.body.previewed.values).toEqual([fastA[0], targetsValueOf("c", "a", "b")]);
      });

      it("are a list of one for a single section", async () => {
        const { route, handler } = many();
        expect((await request(createApp(route, handler)).get("/game/g1/act/fast/b")).body.previewed.values).toEqual([fastA[0], targetsValueOf("b")]);
      });

      it("are a list of one candidate for each plan listed", async () => {
        const { route, handler } = many();
        expect((await request(createApp(route, handler)).get("/game/g1/act/fast")).body.map(({ previewed }: any) => previewed.values[1])).toEqual([
          targetsValueOf("a"),
          targetsValueOf("b"),
          targetsValueOf("c"),
        ]);
      });

      it("are a 404 when any of them resolves to nothing", async () => {
        const { route, handler, planned } = many();
        expect((await request(createApp(route, handler)).get("/game/g1/act/fast/a/z/b")).body).toEqual({ error: "z not found" });
        expect(planned).toEqual([]);
      });
    });

    describe("of an optional argument", () => {
      const optional = () => createRoute({ args: [targetOf("target"), { ...targetOf("path"), many: true, optional: true }] });
      /** The one value of the key `path` of the targets `ids` of `known`, in order. */
      const pathValueOf = (...ids: string[]): ActionRouteValueEntry<BaseObject<Id>[]> => ({ key: "path", value: ids.map((id) => known.get(id)!) });

      it.each(["get", "post"] as const)("are an empty list when it is left off the end of the path: a %s carries the action out with it", async (method) => {
        const { route, handler } = optional();
        const res = await request(createApp(route, handler))[method]("/game/g1/act/a");
        expect(res.status).toBe(200);
        expect(res.body.previewed.values).toEqual([targetValueOf("target", "a"), pathValueOf()]);
      });

      it("are every section left of the path, as for any argument of many values", async () => {
        const { route, handler } = optional();
        expect((await request(createApp(route, handler)).post("/game/g1/act/a/c/b")).body.previewed.values).toEqual([targetValueOf("target", "a"), pathValueOf("c", "b")]);
      });

      it("are an empty list in each plan listed: only the candidates of the arguments before it are listed", async () => {
        const { route, handler } = optional();
        const res = await request(createApp(route, handler)).get("/game/g1/act");
        expect(res.body.map(({ previewed }: any) => previewed.values)).toEqual(["a", "b", "c"].map((id) => [targetValueOf("target", id), pathValueOf()]));
      });

      it("are an empty list for each optional argument left off along with it", async () => {
        const { route, handler } = createRoute({ args: [{ ...targetOf("path"), many: true, optional: true }, { ...targetOf("other"), many: true, optional: true }] });
        expect((await request(createApp(route, handler)).post("/game/g1/act")).body.previewed.values).toEqual([pathValueOf(), { key: "other", value: [] }]);
      });

      it("do not let a POST leave off an argument before it that is not optional", async () => {
        const { route, handler, planned } = optional();
        const res = await request(createApp(route, handler)).post("/game/g1/act");
        expect(res.status).toBe(400);
        expect(planned).toEqual([]);
      });

      it("cannot be left off before an argument that is not optional", async () => {
        const { route, handler, planned } = createRoute({ args: [{ ...targetOf("path"), many: true, optional: true }, textOf("mode")] });
        expect((await request(createApp(route, handler)).post("/game/g1/act")).status).toBe(400);
        expect(planned).toEqual([]);
      });
    });
  });

  it("has no other routes: only GET and POST on the action", async () => {
    const { route, handler } = createRoute();
    const app = createApp(route, handler);
    for (const method of ["put", "delete"] as const) {
      expect((await request(app)[method]("/game/g1/act/fast/a")).status, method).toBe(404);
    }
  });
});
