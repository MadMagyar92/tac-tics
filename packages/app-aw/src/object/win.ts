import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameReferenceId, type WinObject } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class WinObjectHandler extends MemoryObjectHandler<GameReferenceId, WinObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Win, appConfigPath, appConfig);
    }
};
