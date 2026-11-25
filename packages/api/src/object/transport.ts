import { BaseObject } from "./app";
import { UnitReferenceId } from "./unit";

export type TransportObject = BaseObject<UnitReferenceId> & {
  unitIds: string[];
};
