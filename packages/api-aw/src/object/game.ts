import type { BaseObject, Id, ObjectInput } from "@tac-tics/api";

export type GameReferenceId = Id & {
  gameId: string;
};

export type GameObject = BaseObject<Id> & {
  turn: number;
  playerTurn: number;
  mapId: string;
  winnerId: string | undefined;
};

export type GameObjectInput = ObjectInput & {
  game: GameObject;
};
