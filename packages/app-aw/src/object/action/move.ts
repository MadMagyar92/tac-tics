import type { AppConfig } from "@tac-tics/api";
import { AppScope, type MoveObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class MoveObjectHandler extends MemoryObjectHandler<UnitReferenceId, MoveObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Move, appConfigPath, appConfig);
    }
};
