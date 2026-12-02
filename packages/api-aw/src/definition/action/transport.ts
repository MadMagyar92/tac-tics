import type { Definition, DefinitionKey } from "@tac-tics/api";

export type TransportAllowedDefinition = {
  unit: DefinitionKey;
};

export type TransportDefinition = Definition & {
  maxUnits: number;
  allowed: TransportAllowedDefinition[];
};
