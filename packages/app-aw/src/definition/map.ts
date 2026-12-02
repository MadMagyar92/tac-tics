import type { AppConfig } from "@tac-tics/api";
import { AppScope, type MapDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class MapDefinitionHandler extends MemoryDefinitionHandler<MapDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Map, appConfigPath, appConfig);
    }
};
