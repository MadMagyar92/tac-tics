import type { AppConfig } from "@tac-tics/api";
import { AppScope, type StealthObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class StealthObjectHandlerImpl extends MemoryObjectHandlerImpl<UnitReferenceId, StealthObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Stealth, appConfigPath, appConfig);
    }
};
