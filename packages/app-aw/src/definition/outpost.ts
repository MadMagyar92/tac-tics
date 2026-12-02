import type { AppConfig } from "@tac-tics/api";
import { AppScope, type OutpostDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class OutpostDefinitionHandler extends MemoryDefinitionHandler<OutpostDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Outpost, appConfigPath, appConfig);
    }
};
