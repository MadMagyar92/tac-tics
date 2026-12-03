import type { ActionHandler, ActionInput, ActionPlan, ActionResult, ActionService, DefinitionService, ObjectService } from "@tac-tics/api";

export abstract class BaseActionHandler<I extends ActionInput, P extends ActionPlan, R extends ActionResult> implements ActionHandler<I, P, R> {
  protected constructor(readonly name: string) {}
  accept(name: string): boolean {
    return name === this.name;
  }
  abstract plan(input: I): P | undefined;
  abstract preview(plan: P): R;
  abstract commit(result: R): boolean;
  execute(plan: P): R {
    const result = this.preview(plan);
    if (!this.commit(result)) {
      throw new Error(`The result of the action ${result.name} could not be committed`);
    }
    return result;
  }
};

/**
 * Makes the handler of one action, on the object service it saves to and the definition service it reads the rules from.
 * A handler that reads no definitions may take the object service alone.
 */
export type ActionHandlerType = new (objectService: ObjectService, definitionService: DefinitionService) => ActionHandler<ActionInput, ActionPlan, ActionResult>;

/**
 * Carries out any action, by handing each call to the first of its handlers that accepts the name of the action.
 * Every call on an action no handler accepts throws an error.
 *
 * Each handler is made once, from the type given when the service is made, so every call for an action reaches the same
 * handler.
 */
export class ActionServiceImpl implements ActionService {
  private readonly handlers: ActionHandler<ActionInput, ActionPlan, ActionResult>[];

  constructor(objectService: ObjectService, definitionService: DefinitionService, handlerTypes: ActionHandlerType[]) {
    this.handlers = handlerTypes.map((HandlerType) => new HandlerType(objectService, definitionService));
  }

  plan<I extends ActionInput, P extends ActionPlan>(input: I): P | undefined {
    return this.getHandlerFromName(input.name).plan(input) as P | undefined;
  }

  preview<P extends ActionPlan, R extends ActionResult>(plan: P): R {
    return this.getHandlerFromName(plan.name).preview(plan) as R;
  }

  commit<R extends ActionResult>(result: R): boolean {
    return this.getHandlerFromName(result.name).commit(result);
  }

  execute<P extends ActionPlan, R extends ActionResult>(plan: P): R {
    return this.getHandlerFromName(plan.name).execute(plan) as R;
  }

  private getHandlerFromName(name: string): ActionHandler<ActionInput, ActionPlan, ActionResult> {
    const handler = this.handlers.find((handler) => handler.accept(name));
    if (!handler) {
      throw new Error(`No action handler accepts the action "${name}"`);
    }
    return handler;
  }
};
