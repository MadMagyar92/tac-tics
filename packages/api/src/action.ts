import { DefinitionService } from "./definition";
import { ObjectService } from "./object";

/**
 * Contains the action name, game state, and all other object parameters to
 * formulate an {@link ActionPlan}.
 */
export type ActionInput = {
  name: string;
};

/**
 * Contains the game objects to transform and any other action properties.
 * The action plan has all the  necessary information to generate an
 * {@link ActionResult} without any additional object loads.
 */
export type ActionPlan = {
  name: string;
};

/**
 * Contains the transformed objects of an {@link ActionPlan}, which can then be
 * committed.
 */
export type ActionResult = {
    name: string;
};

/**
 * A handler for executing a single action. Fundamentally, actions transform objects.
 * Before an action can be executed, it must be processed as a plan, which serves
 * as a cacheable representation of the input.
 *
 * A plan can be previewed as many times as needed, since nothing is saved until
 * its result is committed.
 */
export interface ActionHandler<I extends ActionInput, P extends ActionPlan, R extends ActionResult> {

  /**
   * Get the name of the action the handler carries out.
   * Each handler carries out exactly one action, under a name no other handler has.
   *
   * @returns The name of the action.
   */
  getName(): string;
  
  /**
   * Formulate an {@link ActionPlan} that can yield an {@link ActionResult}.
   * All the context for executing the action should be within the {@link ActionPlan}.
   * 
   * @param input The action name and properties to formulate a plan.
   * @returns An {@link ActionPlan} if the action is possible, otherwise `undefined`.
   */
  plan(input: I): P | undefined;

  /**
   * Transform the objects of an {@link ActionPlan} into an {@link ActionResult}.
   * Nothing is saved, so the same plan always gives the same result.
   *
   * @param plan The action plan to preview.
   * @returns The result of the action.
   */
  preview(plan: P): R;

  /**
   * Save the transformed objects of an {@link ActionResult}.
   * This is the only step of an action that changes anything.
   *
   * @param result The action result to commit.
   * @returns true if the commit was successfully saved, otherwise false
   */
  commit(result: R): boolean;
};

/**
 * The constructor of an {@link ActionHandler} for an object or definition
 * service given to the {@link ActionService}.
 *
 * Any class implementing {@link ActionHandler} with this constructor signature
 * satisfies the type, so handlers are registered by class rather than by instance.
 */
export interface ActionHandlerType {

  /**
   * Make an {@link ActionHandler} on the services of an {@link ActionService}.
   * Every handler is made once, when the {@link ActionService} is made.
   *
   * @param objectService The service for loading and saving game objects.
   * @param definitionService The service for loading game definitions.
   * @returns The {@link ActionHandler} of a single action.
   */
  new (objectService: ObjectService, definitionService: DefinitionService): ActionHandler<ActionInput, ActionPlan, ActionResult>;
};

/**
 * A service for executing any action. It hands each call to the
 * {@link ActionHandler} whose name is the name of the action.
 *
 * Every call on an action no handler accepts throws an error.
 */
export interface ActionService {

  /**
   * Formulate the {@link ActionPlan} of an action with the handler of its name.
   * Planning an input whose name no handler accepts throws an error.
   *
   * @param input The action name and properties to formulate a plan.
   * @returns An {@link ActionPlan} if the action is possible, otherwise `undefined`.
   */
  plan<I extends ActionInput, P extends ActionPlan>(input: I): P | undefined;

  /**
   * Preview an {@link ActionPlan} with the handler of the name the plan holds.
   * Nothing is saved, so the same plan always gives the same result.
   *
   * @param plan The action plan to preview.
   * @returns The result of the action.
   */
  preview<P extends ActionPlan, R extends ActionResult>(plan: P): R;

  /**
   * Save the transformed objects of an {@link ActionResult} with the handler of the name the result holds.
   * This is the only step of an action that changes anything.
   *
   * @param result The action result to commit.
   * @returns `true` if the commit was successfully saved, otherwise `false`.
   */
  commit<R extends ActionResult>(result: R): boolean;

  /**
   * Preview and then commit an {@link ActionPlan} with the handler of the name the plan holds.
   *
   * @param plan The action plan to commit.
   * @returns The committed result of the action.
   */
  execute<P extends ActionPlan, R extends ActionResult>(plan: P): R;
};