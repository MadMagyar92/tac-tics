import type { Definition, DefinitionKey } from "@tac-tics/api";

export type MoveCostDefinition = {
  terrain: DefinitionKey;
  cost: number;
};

export type MoveDefinition = Definition & {
  cost: MoveCostDefinition[];
  destroyedWithoutFuel: boolean;
};
