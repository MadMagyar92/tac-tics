import type { AppConfig } from "@tac-tics/api";
import { AppScope, type MoveObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class MoveObjectHandlerImpl extends MemoryObjectHandlerImpl<UnitReferenceId, MoveObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Move, appConfigPath, appConfig);
    }
};
