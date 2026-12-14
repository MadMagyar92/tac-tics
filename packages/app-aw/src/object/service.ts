import { ObjectServiceImpl } from "@tac-tics/app";
import { AttackObjectHandler } from "./action/attack";
import { CaptureObjectHandler } from "./action/capture";
import { DeployObjectHandler } from "./action/deploy";
import { MoveObjectHandler } from "./action/move";
import { StealthObjectHandler } from "./action/stealth";
import { SupplyObjectHandler } from "./action/supply";
import { TransportObjectHandler } from "./action/transport";
import { GameObjectHandler } from "./game";
import { MapObjectHandler } from "./map";
import { OutpostObjectHandler } from "./outpost";
import { PlayerObjectHandler } from "./player";
import { TeamObjectHandler } from "./team";
import { TerrainObjectHandler } from "./terrain";
import { UnitObjectHandler } from "./unit";
import { WinObjectHandler } from "./win";

export class AWObjectServiceImpl extends ObjectServiceImpl {
    constructor(appConfigPath: string) {
        super(appConfigPath, [
            AttackObjectHandler,
            CaptureObjectHandler,
            DeployObjectHandler,
            GameObjectHandler,
            MapObjectHandler,
            MoveObjectHandler,
            OutpostObjectHandler,
            PlayerObjectHandler,
            StealthObjectHandler,
            SupplyObjectHandler,
            TeamObjectHandler,
            TerrainObjectHandler,
            TransportObjectHandler,
            UnitObjectHandler,
            WinObjectHandler,
        ]);
    }
};
