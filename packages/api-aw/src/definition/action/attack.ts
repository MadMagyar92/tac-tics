import type { Definition, DefinitionKey } from "@tac-tics/api";

export type AttackDamageDefinition = {
    unit: DefinitionKey;
    damage: number;
};

export type AttackDefinition = Definition & {
    ammoMax: number;
    rangeMin: number;
    rangeMax: number;
    damage: AttackDamageDefinition[];
};
