import type { BaseObject } from "@tac-tics/api";
import type { UnitReferenceId } from "../unit";

export type TransportObject = BaseObject<UnitReferenceId> & {
  unitIds: string[];
};
