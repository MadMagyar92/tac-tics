import type { UiBaseObject } from "@tac-tics/api";
import type { GameObjectInput, GameReferenceId } from "./game";

export type UnitReferenceId = GameReferenceId & {
  unitId: string;
};

export type UnitObject = UiBaseObject<GameReferenceId> & {
  moved: boolean;
  acted: boolean;
  health: number;
  playerId: string;
  moveId: string;
  attackIds: string[];
  transportId: string | undefined;
  captureId: string | undefined;
  supplyId: string | undefined;
  stealthId: string | undefined;
};

export type UnitObjectInput = GameObjectInput & {
  unit: UnitObject;
};
