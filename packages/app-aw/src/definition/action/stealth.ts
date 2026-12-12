import type { AppConfig } from "@tac-tics/api";
import { AppScope, type StealthDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class StealthDefinitionHandler extends MemoryDefinitionHandler<StealthDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Stealth, appConfigPath, appConfig);
    }
};
