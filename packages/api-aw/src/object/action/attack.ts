import type { BaseObject } from "@tac-tics/api";
import type { UnitReferenceId } from "../unit";

export type AttackObject = BaseObject<UnitReferenceId> & {
  ammo: number;
};
