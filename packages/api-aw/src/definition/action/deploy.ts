import type { Definition, DefinitionKey } from "@tac-tics/api";

export type DeployAllowedDefinition = {
  unit: DefinitionKey;
};

export type DeployDefinition = Definition & {
  allowed: DeployAllowedDefinition[];
};
