import type { AppConfig } from "@tac-tics/api";
import { AppScope, type GameReferenceId, type PlayerObject } from "@tac-tics/api-aw";
import { MemoryObjectHandler } from "@tac-tics/app";

export class PlayerObjectHandler extends MemoryObjectHandler<GameReferenceId, PlayerObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(AppScope.Player, appConfigPath, appConfig);
    }
};
