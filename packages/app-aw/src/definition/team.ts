import type { AppConfig } from "@tac-tics/api";
import { AppScope, type TeamDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandler } from "@tac-tics/app";

export class TeamDefinitionHandler extends MemoryDefinitionHandler<TeamDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Team, appConfigPath, appConfig);
    }
};
