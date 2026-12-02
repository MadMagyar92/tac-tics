import type { AppConfig } from "@tac-tics/api";
import { AppScope, type CaptureDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class CaptureDefinitionHandler extends MemoryDefinitionHandler<CaptureDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Capture, appConfigPath, appConfig);
    }
};
