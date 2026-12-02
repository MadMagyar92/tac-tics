import type { Definition, DefinitionKey } from "@tac-tics/api";

export type CaptureAllowedDefinition = {
  outpost: DefinitionKey;
};

export type CaptureDefinition = Definition & {
  allowed: CaptureAllowedDefinition[];
};
