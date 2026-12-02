import type { AppConfig } from "@tac-tics/api";
import { AppScope, type TransportDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class TransportDefinitionHandler extends MemoryDefinitionHandler<TransportDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Transport, appConfigPath, appConfig);
    }
};
