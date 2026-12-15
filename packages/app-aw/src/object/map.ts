import type { AppConfig, Id } from "@tac-tics/api";
import { AppScope, type MapObject } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class MapObjectHandlerImpl extends MemoryObjectHandlerImpl<Id, MapObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Map, appConfigPath, appConfig);
    }
};
