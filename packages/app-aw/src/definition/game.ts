import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class GameDefinitionHandler extends MemoryDefinitionHandler<GameDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Game, appConfigPath, appConfig);
    }
};
