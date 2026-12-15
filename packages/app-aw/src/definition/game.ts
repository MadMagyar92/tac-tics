import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class GameDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<GameDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Game, appConfigPath, appConfig);
    }
};
