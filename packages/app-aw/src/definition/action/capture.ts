import type { AppConfig } from "@tac-tics/api";
import { AppScope, type CaptureDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class CaptureDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<CaptureDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Capture, appConfigPath, appConfig);
    }
};
