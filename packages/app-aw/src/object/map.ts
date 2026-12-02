import type { AppConfig, Id } from "@tac-tics/api";
import { AppScope, type MapObject } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class MapObjectHandler extends MemoryObjectHandler<Id, MapObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Map, appConfigPath, appConfig);
    }
};
