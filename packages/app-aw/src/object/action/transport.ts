import type { AppConfig } from "@tac-tics/api";
import { AppScope, type TransportObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class TransportObjectHandler extends MemoryObjectHandler<UnitReferenceId, TransportObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Transport, appConfigPath, appConfig);
    }
};
