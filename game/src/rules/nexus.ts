// Nexus delivery and repayment: the two announced tasks the player acts on.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import { type EventName, record } from '../events.ts';
import type { GameState } from '../state.ts';
import { levelOf } from './economy.ts';
import { UPLINK_STATION } from './ids.ts';
import { booked } from './ledger.ts';

/** Times the task was done, if it is still open; refuses otherwise. */
function progress(state: GameState, taskKey: string, event: EventName, interval: number, prefix: string): number {
  const objective = state.run.objectives.find((o) => o.taskKey === taskKey && o.completedAt === null);
  const past = state.events.filter((e) => e.event === event);
  if (!objective || past.length >= objective.target) throw new RuleError(`${prefix}_not_active`);
  if (levelOf(state, UPLINK_STATION) < 1) throw new RuleError('uplink_required');
  const last = past.at(-1);
  if (last && last.tick + interval > state.tick) throw new RuleError(`${prefix}_too_early`);
  return past.length;
}

export function deliver(state: GameState): void {
  const task = config.game.run.tasks.task_nexus_delivery;
  progress(state, 'task_nexus_delivery', 'colony.nexus_delivery', task.interval, 'delivery');
  const { resources } = state;
  if (
    resources.regolith < task.packet_regolith ||
    resources.organics < task.packet_organics ||
    resources.compounds < task.packet_compounds
  ) {
    throw new RuleError('delivery_missing_goods');
  }
  resources.regolith -= task.packet_regolith;
  booked('nexus_delivery', -task.packet_regolith);
  resources.organics -= task.packet_organics;
  resources.compounds -= task.packet_compounds;
  record(state, 'colony.nexus_delivery', {
    regolith: task.packet_regolith,
    organics: task.packet_organics,
    compounds: task.packet_compounds,
  });
}

export function repay(state: GameState): void {
  const { rate, interval } = config.game.run.tasks.task_nexus_repayment;
  const done = progress(state, 'task_nexus_repayment', 'colony.nexus_repayment', interval, 'repayment');
  const planned = (paid: number) => Math.max(0, config.game.run.start_loan - paid * rate);
  // Upkeep that was added to the debt is due together with the instalment.
  const due = rate + Math.max(0, state.run.nexusDebt - planned(done));
  if (state.resources.credits < due) throw new RuleError('repayment_no_credits');
  state.resources.credits -= due;
  state.run.nexusDebt = Math.min(state.run.nexusDebt, planned(done + 1));
  record(state, 'colony.nexus_repayment', { cost: due });
}
