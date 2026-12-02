import type { AppConfig } from "@tac-tics/api";
import { AppScope, type UnitDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class UnitDefinitionHandler extends MemoryDefinitionHandler<UnitDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Unit, appConfigPath, appConfig);
    }
};
