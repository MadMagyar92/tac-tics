import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameReferenceId, type WinObject } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class WinObjectHandlerImpl extends MemoryObjectHandlerImpl<GameReferenceId, WinObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Win, appConfigPath, appConfig);
    }
};
