import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameReferenceId, type UnitObject } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class UnitObjectHandlerImpl extends MemoryObjectHandlerImpl<GameReferenceId, UnitObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Unit, appConfigPath, appConfig);
    }
};
