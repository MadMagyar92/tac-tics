import type { AppConfig } from "@tac-tics/api";
import { AppScope, type MapDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class MapDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<MapDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Map, appConfigPath, appConfig);
    }
};
