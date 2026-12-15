import type { AppConfig } from "@tac-tics/api";
import { AppScope, type TerrainDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class TerrainDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<TerrainDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Terrain, appConfigPath, appConfig);
    }
};
