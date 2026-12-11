import type { ActionHandler, ActionHandlerType, ActionInput, ActionPlan, ActionResult, ActionService, DefinitionService, ObjectService } from "@tac-tics/api";

export class ActionServiceImpl implements ActionService {
  private readonly handlers: ActionHandler<ActionInput, ActionPlan, ActionResult>[];

  constructor(objectService: ObjectService, definitionService: DefinitionService, handlerTypes: ActionHandlerType[]) {
    this.handlers = handlerTypes.map((HandlerType) => new HandlerType(objectService, definitionService));
  }

  plan<I extends ActionInput, P extends ActionPlan>(input: I): P | undefined {
    return this.getHandler(input.name).plan(input) as P | undefined;
  }

  preview<P extends ActionPlan, R extends ActionResult>(plan: P): R {
    return this.getHandler(plan.name).preview(plan) as R;
  }

  commit<R extends ActionResult>(result: R): boolean {
    return this.getHandler(result.name).commit(result);
  }

  execute<P extends ActionPlan, R extends ActionResult>(plan: P): R {
    const result = this.preview<P, R>(plan);
    if (!this.commit(result)) {
      throw new Error(`The result of the action ${result.name} could not be committed`);
    }
    return result;
  }

  private getHandler(name: string): ActionHandler<ActionInput, ActionPlan, ActionResult> {
    const handler = this.handlers.find((handler) => handler.getName() === name);
    if (!handler) {
      throw new Error(`No action handler accepts the action "${name}"`);
    }
    return handler;
  }
};
