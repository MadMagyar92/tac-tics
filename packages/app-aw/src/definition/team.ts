import type { AppConfig } from "@tac-tics/api";
import { AppScope, type TeamDefinition } from "@tac-tics/api-aw";
import { MemoryDefinitionHandlerImpl } from "@tac-tics/app";

export class TeamDefinitionHandlerImpl extends MemoryDefinitionHandlerImpl<TeamDefinition> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Team, appConfigPath, appConfig);
    }
};
