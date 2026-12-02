import type { UiBaseObject } from "@tac-tics/api";
import type { GameObjectInput, GameReferenceId } from "./game";

export type OutpostReferenceId = GameReferenceId & {
  outpostId: string;
};

export type OutpostObject = UiBaseObject<GameReferenceId> & {
  playerId: string | undefined;
  deployId: string | undefined;
};

export type OutpostObjectInput = GameObjectInput & {
  outpost: OutpostObject;
};
