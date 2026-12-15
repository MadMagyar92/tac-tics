import type { AppConfig } from "@tac-tics/api";
import { AppScope, type TransportDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class TransportDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<TransportDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Transport, appConfigPath, appConfig);
    }
};
