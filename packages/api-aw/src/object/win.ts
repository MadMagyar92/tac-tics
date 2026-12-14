import type { BaseObject } from "@tac-tics/api";
import type { GameReferenceId } from "./game";

export type WinObject = BaseObject<GameReferenceId> & {
  playerId: string | undefined;
  teamId: string | undefined;
  turn: number;
  reason: string;
};
