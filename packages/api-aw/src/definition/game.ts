import type { Definition, DefinitionKey } from "@tac-tics/api";

export type GameDefinition = Definition & {
    turnsMax: number;
    playersMax: number;
    unitsMax: number;
    teams: DefinitionKey[];
};
