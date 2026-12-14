import type { BaseObject } from "@tac-tics/api";
import type { GameReferenceId } from "./game";

export type TeamObject = BaseObject<GameReferenceId> & {
  playerIds: string[];
};
