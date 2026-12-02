import type { AppConfig } from "@tac-tics/api";
import { AppScope, type PlayerDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class PlayerDefinitionHandler extends MemoryDefinitionHandler<PlayerDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Player, appConfigPath, appConfig);
    }
};
