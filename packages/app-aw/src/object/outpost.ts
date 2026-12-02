import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameReferenceId, type OutpostObject } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class OutpostObjectHandler extends MemoryObjectHandler<GameReferenceId, OutpostObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Outpost, appConfigPath, appConfig);
    }
};
