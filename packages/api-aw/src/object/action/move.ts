import type { BaseObject } from "@tac-tics/api";
import type { UnitReferenceId } from "../unit";

export type MoveObject = BaseObject<UnitReferenceId> & {
  fuel: number;
};
