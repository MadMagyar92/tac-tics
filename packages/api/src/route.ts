import { ActionInput, ActionResult } from "./action";
import { DefinitionKey } from "./definition";
import { BaseObject, ObjectInput, ObjectService } from "./object";

/**
 * Describes the routes of the objects of a scope: they are listed at `/<scope>`, and each is at `/<scope>/<id>`.
 * A route that is a child of another is under the route of an object of its parent, so its objects belong to that object.
 *
 * The identifier of an object that belongs to another is the identifier of the other, with the other's id under the
 * name `<scope>Id` of the other's scope: a unit of a game has a `gameId`, and a move of that unit adds a `unitId`.
 */
export type ObjectRoute = {
  scope: string;
  children: ObjectRoute[];
};

export type ActionRouteValue = BaseObject<any> | BaseObject<any>[] | DefinitionKey;

export type ActionRouteArgument<I extends ObjectInput, O extends ActionRouteValue> = {
  key: string;
  many?: boolean;
  resolve(objectService: ObjectService, input: I, id: string): O | undefined;
  resolveAll?(objectService: ObjectService, input: I): O[];
};

export type ActionRouteValueEntry<O extends ActionRouteValue> = {
  key: string;
  value: O;
};

/**
 * Describes the route of an action. The action is mounted at a certain object {@link Scope},
 * with resolvers that load the objects to be passed as arguments.
 */
export type ActionRoute<I extends ObjectInput, J extends ActionInput & I, R extends ActionResult> = {
  scope: string | undefined;
  name: string;
  arguments: ActionRouteArgument<I, any>[];
  buildInput(objectService: ObjectService, name: string, input: I, values: ActionRouteValueEntry<any>[]): J | undefined;
  chain?: ActionRouteChain<R>[];
};

/**
 * Describes an action carried out after another, on a POST, with the input it builds from the result of the other. It is skipped when its
 * input cannot be built or it cannot be carried out.
 *
 * Every action of a chain is given the result of the action the chain follows, not of the action of the chain before it, so what the actions
 * before it changed is read from the object service, which holds every change they saved.
 */
export interface ActionRouteChain<R extends ActionResult> {
  buildInput(objectService: ObjectService, result: R): ActionInput | undefined;
};
