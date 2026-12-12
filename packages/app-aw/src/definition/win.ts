import type { AppConfig } from "@tac-tics/api";
import { AppScope, type WinDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class WinDefinitionHandler extends MemoryDefinitionHandler<WinDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Win, appConfigPath, appConfig);
    }
};
