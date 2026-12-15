import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameReferenceId, type OutpostObject } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class OutpostObjectHandlerImpl extends MemoryObjectHandlerImpl<GameReferenceId, OutpostObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Outpost, appConfigPath, appConfig);
    }
};
