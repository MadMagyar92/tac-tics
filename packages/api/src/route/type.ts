import { ActionInput, ActionResult } from "../action/type";
import { DefinitionKey } from "../definition/type";
import { ObjectService } from "../object/service";
import { BaseObject, ObjectInput } from "../object/type";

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

/**
 * Describes an argument of the route of an action: the section of the path at its place, or with `many`, every section left of the path, each resolved
 * to an object or a definition. A `GET` that leaves the argument off the end of the path lists the result of each of the candidates of `resolveAll`.
 *
 * An `optional` argument holds many sections, and can be left off the end of the path, along with the arguments after it, which must be optional too.
 * It then holds no sections, and is never listed, so leaving it off carries the action out.
 */
export type ActionRouteArgument<I extends ObjectInput, O extends ActionRouteValue> = {
  key: string;
  many?: boolean;
  optional?: boolean;
  resolve(objectService: ObjectService, input: I, id: string): O | undefined;
  resolveAll?(objectService: ObjectService, input: I): O[];
};

export type ActionRouteValueEntry<O extends ActionRouteValue> = {
  key: string;
  value: O;
};

/**
 * Describes the route of an action. The action is mounted at a certain object {@link Scope},
 * with resolvers that load the objects to be passed as arguments. It can be carried out after a `move`, and is followed by each {@link PassiveRoute}
 * that follows its name.
 */
export type ActionRoute<I extends ObjectInput, J extends ActionInput & I, R extends ActionResult> = {
  scope: string | undefined;
  name: string;
  arguments: ActionRouteArgument<I, any>[];
  inputOf(objectService: ObjectService, name: string, input: I, values: ActionRouteValueEntry<any>[]): J | undefined;
  move?: ActionRouteMove<I, ActionResult>;
};

/**
 * Describes the move an action is carried out after, as one with it: the move is planned and previewed first, with the input it builds from the objects and the values of
 * the route, then the action is planned on the objects the move gives it from its preview, so neither is saved unless both can be carried out. The move is skipped when its
 * input cannot be built, and the action is planned on the objects of the route, but when the move cannot be carried out, or gives no objects, neither can the action.
 *
 * Nothing the move changes is saved until both are planned, so the action reads every object the move does not give it from the object service, as it was before the move.
 * The results of the move, if it is carried out, and of the action are returned together, under `move` and `action`.
 */
export interface ActionRouteMove<I extends ObjectInput, R extends ActionResult> {
  inputOf(objectService: ObjectService, input: I, values: ActionRouteValueEntry<any>[]): ActionInput | undefined;
  getObjectInput(input: I, result: R): I | undefined;
};

/**
 * Describes a passive action: one with no route of its own, carried out on a POST to the route of an action its `triggerOn` names, right after that
 * action, with the input it builds from the result of that action. It is skipped when its input cannot be built or it cannot be carried out.
 *
 * The passive actions that follow an action are carried out in the order of their routes, each after the one before it, and every passive
 * action that follows it in turn, are carried out, so what those changed is read from the object service. Passive actions that follow each
 * other in a loop are refused, unless one of them is a {@link ConditionalPassiveRoute}: the router of an action throws when it is made with them.
 */
export interface PassiveRoute<R extends ActionResult> {
  name: string;
  triggerOn: string[];
  inputOf(objectService: ObjectService, name: string, result: R): ActionInput | undefined;
};

/**
 * Describes a {@link PassiveRoute} carried out only after a result of an action it follows that triggers it, such as the end of a turn whose start defeats
 * the player who takes it. Its input is built only from a result that triggers it.
 *
 * It may follow an action that it is itself followed by, in turn, since its trigger stops the loop: the router of an action leaves it out when it refuses
 * passive actions that follow each other in a loop, so its trigger must stop being met, such as a defeat, which no player suffers twice.
 */
export interface ConditionalPassiveRoute<R extends ActionResult> extends PassiveRoute<R> {
  triggerIf(result: R): boolean;
};
