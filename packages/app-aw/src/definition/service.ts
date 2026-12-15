import { DefinitionServiceImpl } from "@tac-tics/app";
import { AttackDefinitionHandlerImpl } from "./action/attack";
import { CaptureDefinitionHandlerImpl } from "./action/capture";
import { DeployDefinitionHandlerImpl } from "./action/deploy";
import { MoveDefinitionHandlerImpl } from "./action/move";
import { StealthDefinitionHandlerImpl } from "./action/stealth";
import { SupplyDefinitionHandlerImpl } from "./action/supply";
import { TransportDefinitionHandlerImpl } from "./action/transport";
import { GameDefinitionHandlerImpl } from "./game";
import { MapDefinitionHandlerImpl } from "./map";
import { OutpostDefinitionHandlerImpl } from "./outpost";
import { PlayerDefinitionHandlerImpl } from "./player";
import { TeamDefinitionHandlerImpl } from "./team";
import { TerrainDefinitionHandlerImpl } from "./terrain";
import { UnitDefinitionHandlerImpl } from "./unit";
import { WinDefinitionHandlerImpl } from "./win";

export class AWDefinitionServiceImpl extends DefinitionServiceImpl {
    constructor(appConfigPath: string) {
        super(appConfigPath, [
            AttackDefinitionHandlerImpl,
            CaptureDefinitionHandlerImpl,
            DeployDefinitionHandlerImpl,
            GameDefinitionHandlerImpl,
            MapDefinitionHandlerImpl,
            MoveDefinitionHandlerImpl,
            OutpostDefinitionHandlerImpl,
            PlayerDefinitionHandlerImpl,
            StealthDefinitionHandlerImpl,
            SupplyDefinitionHandlerImpl,
            TeamDefinitionHandlerImpl,
            TerrainDefinitionHandlerImpl,
            TransportDefinitionHandlerImpl,
            UnitDefinitionHandlerImpl,
            WinDefinitionHandlerImpl,
        ]);
    }
};
