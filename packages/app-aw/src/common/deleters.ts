import type { ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type AttackObject,
  type CaptureObject,
  type MoveObject,
  type StealthObject,
  type SupplyObject,
  type TransportObject,
  type UnitObject,
} from "@tac-tics/api-aw";

/**
 * Delete a destroyed unit, along with its move, its attacks, its capture, its supply, its stealth and its transport, and every unit its transport holds, in turn.
 * A capture deleted with its unit starts over, as it does when the unit leaves its outpost.
 *
 * @param objectService the object service that holds the unit
 * @param unit the unit to delete
 */
export function deleteUnit(objectService: ObjectService, unit: UnitObject): void {
  const { id: unitId, gameId } = unit.identifier;
  objectService.delete<UnitObject>(AppScope.Unit, unit.identifier);
  objectService.delete<MoveObject>(AppScope.Move, { id: unit.moveId, gameId, unitId });
  for (const id of unit.attackIds) {
    objectService.delete<AttackObject>(AppScope.Attack, { id, gameId, unitId });
  }
  if (unit.captureId) {
    objectService.delete<CaptureObject>(AppScope.Capture, { id: unit.captureId, gameId, unitId });
  }
  if (unit.supplyId) {
    objectService.delete<SupplyObject>(AppScope.Supply, { id: unit.supplyId, gameId, unitId });
  }
  if (unit.stealthId) {
    objectService.delete<StealthObject>(AppScope.Stealth, { id: unit.stealthId, gameId, unitId });
  }
  if (!unit.transportId) {
    return;
  }
  const transport = objectService.delete<TransportObject>(AppScope.Transport, { id: unit.transportId, gameId, unitId });
  for (const id of transport?.unitIds ?? []) {
    const loaded = objectService.load<UnitObject>(AppScope.Unit, { id, gameId });
    if (loaded) {
      deleteUnit(objectService, loaded);
    }
  }
}
