// Trade advantage, trading post and Nexus imports.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState } from '../state.ts';
import { advisorId, isLocked } from './ap.ts';
import { levelOf, workingLevel } from './economy.ts';
import { TRADING_POST, UPLINK_STATION } from './ids.ts';
import { curveYield, knowledgeLevel } from './knowledge.ts';
import { RESOURCE_KEYS } from './levelDown.ts';
import { booked } from './ledger.ts';
import { nexusDelivery, nexusPrice } from './nexusEffects.ts';

export type Channel = 'bar' | 'merchant' | 'nexus';

/** Handelsposten tier from which a channel gets its discount. */
export const TRADING_POST_TIER: Record<Channel, number> = { bar: 1, merchant: 2, nexus: 3 };

/** Trader advisor rank, 0 without one. A locked advisor does not count. */
export function consulRank(state: GameState): number {
  const consul = state.advisors.find((a) => a.personellId === advisorId('trader'));
  return consul && !isLocked(state, consul) ? consul.rank : 0;
}

/** Handelsvorteil of a channel in basis points; additive sources, silently capped. */
export function tradeAdvantage(state: GameState, channel: Channel): number {
  const curve: Record<string, number> = config.knowledge.trade.trade_price_bonus_per_lv;
  const consul = channel === 'bar' ? (config.game.bar.trader_discount[consulRank(state)] ?? 0) : 0;
  const post =
    workingLevel(state, TRADING_POST) >= TRADING_POST_TIER[channel]
      ? config.buildings.tradingPost.merchant_price_bonus
      : 0;
  const knowledge = curveYield(curve, knowledgeLevel(state, 'trade'));
  const sum = Math.round(consul * 10000) + Math.round(post * 10000) + knowledge * 100;
  return Math.min(sum, Math.round(config.game.bar.trade_terms.silent_cap[channel] * 10000));
}

/** Get side: more goods for the same price, rounded half up. */
export const applyToAmount = (amount: number, basisPoints: number): number =>
  Math.trunc((amount * (10000 + basisPoints) + 5000) / 10000);

/** Credit prices: cheaper, never below 1. */
export const applyToPrice = (price: number, basisPoints: number): number =>
  price <= 0 ? price : Math.max(1, Math.trunc((price * (10000 - basisPoints) + 5000) / 10000));

export function unitPrice(state: GameState, resourceId: number): number {
  const delayed: Partial<Record<string, number>> = config.game.economy.delayed_import_price;
  const base = delayed[String(resourceId)] ?? config.game.economy.compound_import_price;
  return nexusPrice(state, applyToPrice(base, tradeAdvantage(state, 'nexus')));
}

/** Checks in the order of the PHP routes; returns the price paid. */
function payImport(state: GameState, resourceId: number, amount: number): number {
  if (!Number.isInteger(amount) || amount < 1 || amount > 9999) throw new RuleError('invalid_amount');
  if (levelOf(state, UPLINK_STATION) < 1) throw new RuleError('uplink_required');
  const cost = amount * unitPrice(state, resourceId);
  if (cost > state.resources.credits) throw new RuleError('credit_limit');
  state.resources.credits -= cost;
  return cost;
}

/** Werkstoffe arrive at once. */
export function importCompounds(state: GameState, amount: number): void {
  const cost = payImport(state, 4, amount);
  state.resources.compounds += amount;
  record(state, 'colony.compounds_imported', { amount, cost });
}

/** Sols until Regolith or Organics ordered now arrive; a better Uplink Station shortens the wait. */
export function importDelay(state: GameState): number {
  const delays: Partial<Record<string, number>> = config.game.economy.delayed_import_delivery_ticks;
  const level = Math.min(levelOf(state, UPLINK_STATION), Math.max(...Object.keys(delays).map(Number)));
  return nexusDelivery(state, delays[String(level)] ?? 5);
}

/** Regolith and Organics arrive some Sols later. */
export function importDelayed(state: GameState, resourceId: number, amount: number): void {
  if (resourceId !== 3 && resourceId !== 5) throw new RuleError('invalid_resource');
  const cost = payImport(state, resourceId, amount);
  const arrives = state.tick + importDelay(state);
  state.nexusImports.push({ resourceId, amount, deliverAtTick: arrives });
  record(state, 'colony.nexus_import_requested', { resource_id: resourceId, amount, cost, arrives });
}

/** Sol tick: due imports go into stock. */
export function nexusImportDeliveries(state: GameState): void {
  const due = (i: GameState['nexusImports'][number]) => i.deliverAtTick <= state.tick;
  for (const { resourceId, amount } of state.nexusImports.filter(due)) {
    const key = RESOURCE_KEYS.get(resourceId as 3);
    if (key) state.resources[key] += amount;
    if (key === 'regolith') booked('import', amount);
    record(state, 'colony.nexus_import_delivered', { resource_id: resourceId, amount });
  }
  state.nexusImports = state.nexusImports.filter((i) => !due(i));
}
