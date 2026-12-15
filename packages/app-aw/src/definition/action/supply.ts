import type { AppConfig } from "@tac-tics/api";
import { AppScope, type SupplyDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class SupplyDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<SupplyDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Supply, appConfigPath, appConfig);
    }
};
