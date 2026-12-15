import type { ActionHandler, ObjectService } from "@tac-tics/api";
import type { ShutdownActionInput, ShutdownActionPlan, ShutdownActionResult } from "@tac-tics/api-aw";
import { SaveAllActionHandlerImpl } from "./sub/save-all";

export const SHUTDOWN_ACTION = "shutdown";

export class ShutdownActionHandlerImpl implements ActionHandler<ShutdownActionInput, ShutdownActionPlan, ShutdownActionResult> {
  private readonly saveAllHandler: SaveAllActionHandlerImpl;

  constructor(objectService: ObjectService) {
    this.saveAllHandler = new SaveAllActionHandlerImpl(objectService);
  }

  getName(): string {
    return SHUTDOWN_ACTION;
  }

  plan(): ShutdownActionPlan {
    return { name: SHUTDOWN_ACTION, saveAll: this.saveAllHandler.plan() };
  }

  preview(): ShutdownActionResult {
    return { name: SHUTDOWN_ACTION, saveAll: this.saveAllHandler.preview() };
  }

  commit(): boolean {
    return this.saveAllHandler.commit();
  }
};
