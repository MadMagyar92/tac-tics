import { type AppConfig, Scope, type TransportObject, type UnitReferenceId } from "@tac-tics/api";
import { MemoryObjectHandler } from "./app";

export class TransportObjectHandler extends MemoryObjectHandler<UnitReferenceId, TransportObject> {
    constructor(appConfigPath: string, appConfig: AppConfig) {
        super(Scope.Transport, appConfigPath, appConfig);
    }
};
