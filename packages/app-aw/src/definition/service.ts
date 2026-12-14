import { DefinitionServiceImpl } from "@tac-tics/app";
import { AttackDefinitionHandler } from "./action/attack";
import { CaptureDefinitionHandler } from "./action/capture";
import { DeployDefinitionHandler } from "./action/deploy";
import { MoveDefinitionHandler } from "./action/move";
import { StealthDefinitionHandler } from "./action/stealth";
import { SupplyDefinitionHandler } from "./action/supply";
import { TransportDefinitionHandler } from "./action/transport";
import { GameDefinitionHandler } from "./game";
import { MapDefinitionHandler } from "./map";
import { OutpostDefinitionHandler } from "./outpost";
import { PlayerDefinitionHandler } from "./player";
import { TeamDefinitionHandler } from "./team";
import { TerrainDefinitionHandler } from "./terrain";
import { UnitDefinitionHandler } from "./unit";
import { WinDefinitionHandler } from "./win";

/**
 * Serves the definitions of every scope. At start-up it reads the app config at `appConfigPath` and loads the
 * definition file it maps for each scope into memory; after that no file is read again.
 */
export class AWDefinitionServiceImpl extends DefinitionServiceImpl {
    constructor(appConfigPath: string) {
        super(appConfigPath, [
            AttackDefinitionHandler,
            CaptureDefinitionHandler,
            DeployDefinitionHandler,
            GameDefinitionHandler,
            MapDefinitionHandler,
            MoveDefinitionHandler,
            OutpostDefinitionHandler,
            PlayerDefinitionHandler,
            StealthDefinitionHandler,
            SupplyDefinitionHandler,
            TeamDefinitionHandler,
            TerrainDefinitionHandler,
            TransportDefinitionHandler,
            UnitDefinitionHandler,
            WinDefinitionHandler,
        ]);
    }
};
