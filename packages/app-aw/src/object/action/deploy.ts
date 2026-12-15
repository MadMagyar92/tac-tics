import type { AppConfig } from "@tac-tics/api";
import { AppScope, type DeployObject, type OutpostReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandlerImpl } from "@tac-tics/app";

export class DeployObjectHandlerImpl extends MemoryObjectHandlerImpl<OutpostReferenceId, DeployObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Deploy, appConfigPath, appConfig);
    }
};
