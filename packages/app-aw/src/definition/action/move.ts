import type { AppConfig } from "@tac-tics/api";
import { AppScope, type MoveDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class MoveDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<MoveDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Move, appConfigPath, appConfig);
    }
};
