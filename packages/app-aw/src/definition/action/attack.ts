import type { AppConfig } from "@tac-tics/api";
import { AppScope, type AttackDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class AttackDefinitionHandler extends MemoryDefinitionHandler<AttackDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Attack, appConfigPath, appConfig);
    }
};
