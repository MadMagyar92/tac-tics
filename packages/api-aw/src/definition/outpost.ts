import type { Definition, DefinitionKey } from "@tac-tics/api";

export type OutpostDefinition = Definition & {
    defense: number;
    deploy: DefinitionKey | undefined;
    repair: DefinitionKey | undefined;
};
