import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameReferenceId, type TeamObject } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class TeamObjectHandler extends MemoryObjectHandler<GameReferenceId, TeamObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Team, appConfigPath, appConfig);
    }
};
