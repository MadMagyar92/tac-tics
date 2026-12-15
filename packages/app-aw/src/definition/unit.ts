import type { AppConfig } from "@tac-tics/api";
import { AppScope, type UnitDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class UnitDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<UnitDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Unit, appConfigPath, appConfig);
    }
};
