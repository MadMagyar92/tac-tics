import type { AppConfig, Id } from "@tac-tics/api";
import { AppScope, type GameObject } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class GameObjectHandler extends MemoryObjectHandler<Id, GameObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Game, appConfigPath, appConfig);
    }
};
