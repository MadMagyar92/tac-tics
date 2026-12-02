import type { AppConfig } from "@tac-tics/api";
import { AppScope, type SupplyDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class SupplyDefinitionHandler extends MemoryDefinitionHandler<SupplyDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Supply, appConfigPath, appConfig);
    }
};
