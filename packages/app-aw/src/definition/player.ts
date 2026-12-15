import type { AppConfig } from "@tac-tics/api";
import { AppScope, type PlayerDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class PlayerDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<PlayerDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Player, appConfigPath, appConfig);
    }
};
