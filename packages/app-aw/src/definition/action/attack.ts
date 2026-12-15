import type { AppConfig } from "@tac-tics/api";
import { AppScope, type AttackDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class AttackDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<AttackDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Attack, appConfigPath, appConfig);
    }
};
