// The home channel (owner 2027-01-01): the colonists use the line of the Uplink Station to talk to their
// families, and Nexus pays no relay fee meanwhile. Nothing is stored: the last opening decides.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState } from '../state.ts';
import { workingLevel } from './economy.ts';
import { UPLINK_STATION } from './ids.ts';
import { nexusFavour, openRequest, relayFactor } from './nexusEffects.ts';

/** Sols since the line was last handed over, or null if it never was. */
function age(state: GameState): number | null {
  const last = state.events.filter((e) => e.event === 'colony.home_channel_opened').at(-1);
  return last ? state.tick - last.tick : null;
}

/** The Sol from which the line can be handed over (again). */
export function channelReadyTick(state: GameState): number {
  const { sols, pause_sols: pause } = config.game.trust.home_channel;
  const since = age(state);
  return since === null ? state.tick : Math.max(state.tick, state.tick - since + sols + pause);
}

export function channelOpen(state: GameState): boolean {
  const since = age(state);
  return since !== null && since >= 1 && since <= config.game.trust.home_channel.sols;
}

/** Full while the line is open, then it fades out step by step. */
export function channelTrust(state: GameState): number {
  const { trust_per_uplink_level: per, sols, fade_sols: fade } = config.game.trust.home_channel;
  const since = age(state);
  if (since === null || since < 1 || since > sols + fade) return 0;
  const steps = fade + 1;
  const left = steps - Math.max(0, since - sols);
  return Math.round((per * workingLevel(state, UPLINK_STATION) * left) / steps);
}

export const relayIncome = (state: GameState): number =>
  channelOpen(state)
    ? 0
    : workingLevel(state, UPLINK_STATION) * config.game.credits.relay_bonus_per_uplink_level * relayFactor(state);

export function openHomeChannel(state: GameState): void {
  if (workingLevel(state, UPLINK_STATION) < 1) throw new RuleError('uplink_required');
  // Handing it over now would make both answers worthless.
  if (openRequest(state)?.kind === 'relay') throw new RuleError('home_channel_asked');
  if (nexusFavour(state, 'relay') === false) throw new RuleError('home_channel_cut');
  if (channelReadyTick(state) > state.tick) throw new RuleError('home_channel_busy');
  const first = age(state) === null;
  record(state, 'colony.home_channel_opened');
  if (first) record(state, 'run.nexus_home_channel');
}
