import type { AppConfig } from "@tac-tics/api";
import { AppScope, type CaptureObject, type UnitReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class CaptureObjectHandlerImpl extends MemoryObjectHandlerImpl<UnitReferenceId, CaptureObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Capture, appConfigPath, appConfig);
    }
};
