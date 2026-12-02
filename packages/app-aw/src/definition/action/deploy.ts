import type { AppConfig } from "@tac-tics/api";
import { AppScope, type DeployDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class DeployDefinitionHandler extends MemoryDefinitionHandler<DeployDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Deploy, appConfigPath, appConfig);
    }
};
