import type { AppConfig } from "@tac-tics/api";
import { AppScope, type AttackObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class AttackObjectHandlerImpl extends MemoryObjectHandlerImpl<UnitReferenceId, AttackObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Attack, appConfigPath, appConfig);
    }
};
