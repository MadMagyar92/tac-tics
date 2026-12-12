import type { BaseObject } from "@tac-tics/api";
import type { GameReferenceId } from "./game";

export type PlayerObject = BaseObject<GameReferenceId> & {
  order: number;
  funds: number;
  defeated: boolean;
};
