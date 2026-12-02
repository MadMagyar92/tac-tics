import type { BaseObject } from "@tac-tics/api";
import type { UnitReferenceId } from "../unit";

export type CaptureObject = BaseObject<UnitReferenceId> & {
  health: number;
};
