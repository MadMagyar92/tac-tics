import type { ActionHandler } from "@tac-tics/api";
import type { ShutdownActionInput, ShutdownActionPlan, ShutdownActionResult } from "@tac-tics/api-aw";

export const SHUTDOWN_ACTION = "shutdown";

/**
 * Shuts the server down, as a server action on no object. It changes nothing itself: the save of all objects that follows it writes every object held in memory
 * to the object file of its scope, and the server stops once the response is sent.
 *
 * It can always be carried out, so a shutdown never leaves what the server holds in memory unwritten.
 */
export class ShutdownActionHandler implements ActionHandler<ShutdownActionInput, ShutdownActionPlan, ShutdownActionResult> {
  getName(): string {
    return SHUTDOWN_ACTION;
  }

  plan(): ShutdownActionPlan {
    return { name: SHUTDOWN_ACTION };
  }

  preview(): ShutdownActionResult {
    return { name: SHUTDOWN_ACTION };
  }

  commit(): boolean {
    return true;
  }
};
