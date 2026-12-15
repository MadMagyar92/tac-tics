import { ObjectServiceImpl } from "@tac-tics/app";
import { AttackObjectHandlerImpl } from "./action/attack";
import { CaptureObjectHandlerImpl } from "./action/capture";
import { DeployObjectHandlerImpl } from "./action/deploy";
import { MoveObjectHandlerImpl } from "./action/move";
import { StealthObjectHandlerImpl } from "./action/stealth";
import { SupplyObjectHandlerImpl } from "./action/supply";
import { TransportObjectHandlerImpl } from "./action/transport";
import { GameObjectHandlerImpl } from "./game";
import { MapObjectHandlerImpl } from "./map";
import { OutpostObjectHandlerImpl } from "./outpost";
import { PlayerObjectHandlerImpl } from "./player";
import { TeamObjectHandlerImpl } from "./team";
import { TerrainObjectHandlerImpl } from "./terrain";
import { UnitObjectHandlerImpl } from "./unit";
import { WinObjectHandlerImpl } from "./win";

export class AWObjectServiceImpl extends ObjectServiceImpl {
    constructor(appConfigPath: string) {
        super(appConfigPath, [
            AttackObjectHandlerImpl,
            CaptureObjectHandlerImpl,
            DeployObjectHandlerImpl,
            GameObjectHandlerImpl,
            MapObjectHandlerImpl,
            MoveObjectHandlerImpl,
            OutpostObjectHandlerImpl,
            PlayerObjectHandlerImpl,
            StealthObjectHandlerImpl,
            SupplyObjectHandlerImpl,
            TeamObjectHandlerImpl,
            TerrainObjectHandlerImpl,
            TransportObjectHandlerImpl,
            UnitObjectHandlerImpl,
            WinObjectHandlerImpl,
        ]);
    }
};
