import type { Definition, DefinitionKey } from "@tac-tics/api";

export type UnitDefinition = Definition & {
    fundsCost: number;
    visionMax: number;
    fuelMax: number;
    moveMax: number;
    move: DefinitionKey;
    ignoreDefense: boolean;
    attacks: DefinitionKey[];
    capture: DefinitionKey | undefined;
    transport: DefinitionKey | undefined;
    supply: DefinitionKey | undefined;
};
