import type { Definition, DefinitionKey } from "@tac-tics/api";

export type SupplyAllowedDefinition = {
  unit: DefinitionKey;
};

export type SupplyDefinition = Definition & {
  allowed: SupplyAllowedDefinition[];
};
