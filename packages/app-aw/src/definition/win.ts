import type { AppConfig } from "@tac-tics/api";
import { AppScope, type WinDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class WinDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<WinDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Win, appConfigPath, appConfig);
    }
};
