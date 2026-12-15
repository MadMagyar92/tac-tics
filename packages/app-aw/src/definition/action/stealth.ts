import type { AppConfig } from "@tac-tics/api";
import { AppScope, type StealthDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class StealthDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<StealthDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Stealth, appConfigPath, appConfig);
    }
};
