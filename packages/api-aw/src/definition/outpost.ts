import type { Definition, DefinitionKey } from "@tac-tics/api";

export type OutpostDefinition = Definition & {
    defense: number;
    headquarters: boolean;
    deploy: DefinitionKey | undefined;
    repair: DefinitionKey | undefined;
};
