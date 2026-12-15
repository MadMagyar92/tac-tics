import type { AppConfig } from "@tac-tics/api";
import { AppScope, type OutpostDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class OutpostDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<OutpostDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Outpost, appConfigPath, appConfig);
    }
};
