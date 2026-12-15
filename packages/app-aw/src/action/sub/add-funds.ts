import type { DefinitionService, ObjectService, ActionHandler } from "@tac-tics/api";
import {
  type AddFundsActionInput,
  type AddFundsActionPlan,
  type AddFundsActionResult,
  AppScope,
  type OutpostObject,
  type PlayerDefinition,
  type PlayerObject,
} from "@tac-tics/api-aw";

export const ADD_FUNDS_ACTION = "add-funds";

const OUTPOST_FUNDS = 1000;

export class AddFundsActionHandlerImpl implements ActionHandler<AddFundsActionInput, AddFundsActionPlan, AddFundsActionResult> {
  constructor(
    private objectService: ObjectService,
    private definitionService: DefinitionService,
  ) {}

  getName(): string {
    return ADD_FUNDS_ACTION;
  }

  plan(input: AddFundsActionInput): AddFundsActionPlan | undefined {
    const { game } = input;
    const player = this.getPlayerFromGame(game.identifier.id, game.playerTurn);
    const definition = player && this.definitionService.get<PlayerDefinition>(player.definition);
    if (!player || !definition) {
      return undefined;
    }

    const outposts = [...this.objectService.loadAllFromGame<OutpostObject>(AppScope.Outpost, game.identifier.id).values()].filter(({ playerId }) => playerId === player.identifier.id);
    return { name: ADD_FUNDS_ACTION, player, funds: outposts.length * OUTPOST_FUNDS, fundsMax: definition.fundsMax };
  }

  private getPlayerFromGame(gameId: string, playerTurn: number): PlayerObject | undefined {
    return [...this.objectService.loadAllFromGame<PlayerObject>(AppScope.Player, gameId).values()].find(({ order, defeated }) => order === playerTurn && !defeated);
  }

  preview({ player, funds, fundsMax }: AddFundsActionPlan): AddFundsActionResult {
    return { name: ADD_FUNDS_ACTION, player: { ...player, funds: Math.max(player.funds, Math.min(player.funds + funds, fundsMax)) } };
  }

  commit({ player }: AddFundsActionResult): boolean {
    this.objectService.save<PlayerObject>(AppScope.Player, player);
    return true;
  }
};
