import type { ActionHandler, ActionHandlerType, ActionInput, ActionPlan, ActionResult, DefinitionService, ObjectService } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { ActionServiceImpl } from "../action";

type TestInput = ActionInput & { plannable: boolean };
type TestPlan = ActionPlan & { value: number };
type TestResult = ActionResult & { value: number };

const name = "test";

/** A handler that doubles the value of its plan into its result, commits it only when `saves` is true, and remembers each stage it runs, in order, in `stages`. */
class StageRecorder implements ActionHandler<TestInput, TestPlan, TestResult> {
  constructor(private stages: string[], private saves: boolean) {}

  getName(): string {
    return name;
  }

  plan(actionInput: TestInput): TestPlan | undefined {
    this.stages.push("plan");
    return actionInput.plannable ? { name, value: 1 } : undefined;
  }

  preview({ value }: TestPlan): TestResult {
    this.stages.push("preview");
    return { name, value: value * 2 };
  }

  commit(_result: TestResult): boolean {
    this.stages.push("commit");
    return this.saves;
  }
};

/** An action service on a {@link StageRecorder} alone, which remembers its stages in `stages` and commits only when `saves` is true. */
function createService(stages: string[], saves = true): ActionServiceImpl {
  const HandlerType: ActionHandlerType = class extends StageRecorder {
    constructor() {
      super(stages, saves);
    }
  };
  return new ActionServiceImpl({} as ObjectService, {} as DefinitionService, [HandlerType]);
}

describe("ActionServiceImpl", () => {
  it("executes by previewing the plan, then committing its result, and gives the committed result", () => {
    const stages: string[] = [];
    const service = createService(stages);

    expect(service.execute({ name, value: 1 })).toEqual({ name, value: 2 });
    expect(stages).toEqual(["preview", "commit"]);
  });

  it("fails to execute a plan whose result cannot be committed", () => {
    const service = createService([], false);

    expect(() => service.execute({ name, value: 1 })).toThrow("The result of the action test could not be committed");
  });

  it("plans nothing when executing: planning is up to the caller", () => {
    const stages: string[] = [];
    const service = createService(stages);

    service.execute({ name, value: 1 });

    expect(stages).not.toContain("plan");
  });

  it("refuses to execute an action no handler accepts", () => {
    const stages: string[] = [];
    const service = createService(stages);

    expect(() => service.execute({ name: "other" })).toThrow('No action handler accepts the action "other"');
    expect(stages).toEqual([]);
  });
});
