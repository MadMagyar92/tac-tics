import type { AppConfig } from "@tac-tics/api";
import { AppScope, type DeployDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class DeployDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<DeployDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Deploy, appConfigPath, appConfig);
    }
};
