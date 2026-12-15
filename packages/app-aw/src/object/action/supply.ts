import type { AppConfig } from "@tac-tics/api";
import { AppScope, type SupplyObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class SupplyObjectHandlerImpl extends MemoryObjectHandlerImpl<UnitReferenceId, SupplyObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Supply, appConfigPath, appConfig);
    }
};
