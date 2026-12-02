import type { AppConfig } from "@tac-tics/api";
import { AppScope, type DeployObject, type OutpostReferenceId } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class DeployObjectHandler extends MemoryObjectHandler<OutpostReferenceId, DeployObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Deploy, appConfigPath, appConfig);
    }
};
