import type { AppConfig, Id } from "@tac-tics/api";
import { AppScope, type GameObject } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class GameObjectHandlerImpl extends MemoryObjectHandlerImpl<Id, GameObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Game, appConfigPath, appConfig);
    }
};
