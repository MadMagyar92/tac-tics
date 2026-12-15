import type { AppConfig } from "@tac-tics/api";
import { AppScope, type TransportObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class TransportObjectHandlerImpl extends MemoryObjectHandlerImpl<UnitReferenceId, TransportObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Transport, appConfigPath, appConfig);
    }
};
