import type { AppConfig } from "@tac-tics/api";
import { AppScope, type TerrainDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class TerrainDefinitionHandler extends MemoryDefinitionHandler<TerrainDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Terrain, appConfigPath, appConfig);
    }
};
