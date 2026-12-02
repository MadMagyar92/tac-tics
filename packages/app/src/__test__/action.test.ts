import { type ActionInput, type ActionPlan, type ActionResult } from "@tac-tics/api";
import { describe, expect, it } from "vitest";
import { BaseActionHandler } from "../action";

type TestInput = ActionInput & { plannable: boolean };
type TestPlan = ActionPlan & { value: number };
type TestResult = ActionResult & { value: number };

const name = "test";

/** A handler that doubles the value of its plan into its result, commits it only when `saves` is true, and remembers each stage it runs, in order. */
class StageRecorder extends BaseActionHandler<TestInput, TestPlan, TestResult> {
  stages: string[] = [];

  constructor(private saves = true) {
    super(name);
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

describe("BaseActionHandler", () => {
  it("executes by previewing the plan, then committing its result, and gives the committed result", () => {
    const handler = new StageRecorder();

    expect(handler.execute({ name, value: 1 })).toEqual({ name, value: 2 });
    expect(handler.stages).toEqual(["preview", "commit"]);
  });

  it("fails to execute a plan whose result cannot be committed", () => {
    const handler = new StageRecorder(false);

    expect(() => handler.execute({ name, value: 1 })).toThrow("The result of the action test could not be committed");
  });

  it("plans nothing when executing: planning is up to the caller", () => {
    const handler = new StageRecorder();

    handler.execute({ name, value: 1 });

    expect(handler.stages).not.toContain("plan");
  });

  it("accepts only the name it is made with", () => {
    const handler = new StageRecorder();

    expect(handler.accept("test")).toBe(true);
    expect(handler.accept("other")).toBe(false);
  });
});
