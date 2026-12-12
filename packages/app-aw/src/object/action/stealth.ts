import type { AppConfig } from "@tac-tics/api";
import { AppScope, type StealthObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class StealthObjectHandler extends MemoryObjectHandler<UnitReferenceId, StealthObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Stealth, appConfigPath, appConfig);
    }
};
