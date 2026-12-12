import type { ActionHandler, DefinitionService, ObjectService } from "@tac-tics/api";
import {
  AppScope,
  type AttackObject,
  type MoveObject,
  type PlayerObject,
  type SupplyAllActionInput,
  type SupplyAllActionPlan,
  type SupplyAllActionResult,
  type UnitObject,
} from "@tac-tics/api-aw";
import { getUniqueFromObjects } from "../../common/getters";
import { SUPPLY_ACTION, SupplyActionHandler } from "../command/supply";

export const SUPPLY_ALL_ACTION = "supply-all";

/**
 * Supplies the units beside every unit of the player whose order the game has the turn of that can supply, such as an APC, by handing each unit to the
 * supply handler: only the fuel and ammo the supplies fill up are kept, so supplying is not the action of any of those units, which are left as they were.
 *
 * It has no route of its own: it follows the repair of all units, once the units of the player are ready, so each of their units that has a supply and a unit
 * beside it to supply supplies it. A unit beside two units that supply it is supplied once, and a game in which no player has the order of the turn cannot be supplied.
 */
export class SupplyAllActionHandler implements ActionHandler<SupplyAllActionInput, SupplyAllActionPlan, SupplyAllActionResult> {
  private readonly supplyHandler: SupplyActionHandler;

  constructor(
    private objectService: ObjectService,
    definitionService: DefinitionService,
  ) {
    this.supplyHandler = new SupplyActionHandler(objectService, definitionService);
  }

  getName(): string {
    return SUPPLY_ALL_ACTION;
  }

  plan(input: SupplyAllActionInput): SupplyAllActionPlan | undefined {
    const { game } = input;
    const player = this.getPlayerFromGame(game.identifier.id, game.playerTurn);
    if (!player) {
      return undefined;
    }

    const units = [...this.objectService.loadAllFromGame<UnitObject>(AppScope.Unit, game.identifier.id).values()].filter(({ playerId }) => playerId === player.identifier.id);
    return { name: SUPPLY_ALL_ACTION, supplies: units.flatMap((unit) => this.supplyHandler.plan({ name: SUPPLY_ACTION, game, unit }) ?? []) };
  }

  private getPlayerFromGame(gameId: string, playerTurn: number): PlayerObject | undefined {
    return [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, gameId).values()].find(({ order, defeated }) => order === playerTurn && !defeated);
  }

  preview({ supplies }: SupplyAllActionPlan): SupplyAllActionResult {
    const supplied = supplies.map((supply) => this.supplyHandler.preview(supply));
    return {
      name: SUPPLY_ALL_ACTION,
      moves: getUniqueFromObjects(supplied.flatMap(({ moves }) => moves)),
      attacks: getUniqueFromObjects(supplied.flatMap(({ attacks }) => attacks)),
    };
  }

  commit({ moves, attacks }: SupplyAllActionResult): boolean {
    for (const move of moves) {
      this.objectService.save<MoveObject>(AppScope.Move, move);
    }
    for (const attack of attacks) {
      this.objectService.save<AttackObject>(AppScope.Attack, attack);
    }
    return true;
  }
};
