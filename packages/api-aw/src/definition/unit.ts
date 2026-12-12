import type { Definition, DefinitionKey } from "@tac-tics/api";

export type UnitDefinition = Definition & {
    fundsCost: number;
    fuelMax: number;
    fuelDaily: number;
    moveMax: number;
    ignoreDefense: boolean;
    move: DefinitionKey;
    attacks: DefinitionKey[];
    capture: DefinitionKey | undefined;
    transport: DefinitionKey | undefined;
    supply: DefinitionKey | undefined;
    stealth: DefinitionKey | undefined;
};
