import type { AppConfig } from "@tac-tics/api";
import { AppScope, type MapReferenceId, type TerrainObject } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class TerrainObjectHandlerImpl extends MemoryObjectHandlerImpl<MapReferenceId, TerrainObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Terrain, appConfigPath, appConfig);
    }
};
