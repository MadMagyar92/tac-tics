import type { ActionHandler, ActionInput, ActionPlan, ActionResult } from "@tac-tics/api";

/** Previews a plan with its handler, then commits its result, as the action service executes it, and gives the committed result. */
export function executePlan<I extends ActionInput, P extends ActionPlan, R extends ActionResult>(handler: ActionHandler<I, P, R>, plan: P): R {
  const result = handler.preview(plan);
  if (!handler.commit(result)) {
    throw new Error(`The result of the action ${result.name} could not be committed`);
  }
  return result;
}
