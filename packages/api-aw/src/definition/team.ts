import type { Definition } from "@tac-tics/api";

export type TeamDefinition = Definition & {
  playersMax: number;
};
