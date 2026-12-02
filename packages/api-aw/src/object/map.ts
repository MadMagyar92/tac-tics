import type { BaseObject, Id, ObjectInput } from "@tac-tics/api";

export type MapReferenceId = Id & {
  mapId: string;
};

export type MapObject = BaseObject<Id>;

export type MapObjectInput = ObjectInput & {
  map: MapObject;
};
