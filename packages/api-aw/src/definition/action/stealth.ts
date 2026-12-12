import type { Definition, DefinitionKey } from "@tac-tics/api";

export type StealthAllowedDefinition = {
  unit: DefinitionKey;
};

export type StealthDefinition = Definition & {
  cost: number;
  allowed: StealthAllowedDefinition[];
};
