// The travelling merchant: Corvan's visits, the special inventory and the everyday trade.
import { RuleError } from '../action.ts';
import { buildingById, config } from '../data.ts';
import { record } from '../events.ts';
import type { GameState } from '../state.ts';
import { addOffer, offerKey, roll, SLOT_MERCHANT_BUY, SLOT_MERCHANT_LOT } from './cantina.ts';
import { statusValue, workingLevel } from './economy.ts';
import { BAR } from './ids.ts';
import { liftDailyCap } from './knowledge.ts';
import { foodNeed } from './tick.ts';
import { applyToPrice, consulRank, tradeAdvantage } from './trade.ts';

const TRADEABLE = [3, 4, 5] as const;

/** First visit on a fixed Sol of the run, later ones a fixed gap after the last. */
function scheduledStart(state: GameState): number {
  const rules = config.game.merchant;
  const last = state.merchant.visits.at(-1);
  const target = (anchor: number, min: number, max: number) => roll(state, 1009 + (anchor + 1) * 7919, min, max);
  return last
    ? last.tickEnd + target(last.tickEnd, rules.interval_min, rules.interval_max)
    : target(-1, rules.first_appearance_min, rules.first_appearance_max);
}

function pickItems(state: GameState, tick: number): string[] {
  const available = Object.keys(config.game.merchant.items);
  const count = Math.min(config.game.merchant.items_count, available.length);
  return Array.from({ length: count }, (_, i) => {
    const [picked] = available.splice(roll(state, 997 + tick * 31 + i * 127, 0, available.length - 1), 1);
    return picked ?? '';
  });
}

/** Corvan's buy offer: nothing if even one unit is out of reach. */
function buyOffer(state: GameState): [number, number, number, number] | null {
  const { bar, merchant } = config.game;
  const prices: Record<string, number> = bar.base_prices;
  const seed = 8887 + state.tick * 349;
  const bias = Math.trunc(merchant.commodity.compounds_bias_at_rank3 * 100);
  const resourceId =
    consulRank(state) >= 3 && roll(state, seed + 10, 0, 99) < bias
      ? 4
      : (TRADEABLE[roll(state, seed + 1, 0, TRADEABLE.length - 1)] ?? 3);
  const wanted = roll(state, seed + 2, 1, 5) * 10;
  const raw =
    (prices[String(resourceId)] ?? 40) * (1 + (roll(state, seed + 3, -10, 10) / 100) * (bar.price_variance / 0.2));
  const unit = Math.max(0.01, raw);
  // A lot costs at most about a third of the money at hand.
  const affordable = Math.max(10, Math.floor(state.resources.credits * 0.35));
  if (unit > affordable) return null;
  const amount = Math.min(wanted, Math.max(1, Math.floor(affordable / unit)));
  return [1, Math.max(1, Math.round(unit * amount)), resourceId, amount];
}

/** Organics lots for sale (never below the food reserve) and one offer to buy. */
function commodityOffers(state: GameState, tickEnd: number): void {
  const rules = config.game.merchant.commodity;
  const { tick } = state;
  const expires = tickEnd + 1;
  let available = Math.max(0, state.resources.organics - rules.sell_reserve_multiplier * foodNeed(state));
  const lots = roll(state, 331 + tick * 71, rules.sell_lot_count_min, rules.sell_lot_count_max);
  for (let i = 0; i < lots; i++) {
    const size = roll(state, 4441 + tick * 211 + i * 17, rules.sell_lot_size_min, rules.sell_lot_size_max);
    if (size > available) break;
    available -= size;
    addOffer(state, offerKey(tick, SLOT_MERCHANT_LOT + i), true, expires, [
      rules.sell_resource_id,
      size,
      1,
      size * rules.sell_price_per_unit,
    ]);
  }
  const buy = buyOffer(state);
  if (buy) addOffer(state, offerKey(tick, SLOT_MERCHANT_BUY), true, expires, buy);
}

/** Sol tick: Corvan arrives when a working cantina stands and his time has come. */
export function merchantSol(state: GameState): void {
  const { tick } = state;
  const rules = config.game.merchant;
  if (workingLevel(state, BAR) < 1 || tick < rules.first_appearance_min) return;
  if (state.merchant.visits.some((v) => v.tickEnd >= tick) || tick < scheduledStart(state)) return;

  const tickEnd = tick + rules.duration_ticks - 1;
  const items: Partial<Record<string, { cost: number }>> = rules.items;
  state.merchant.visits.push({
    tickStart: tick,
    tickEnd,
    visited: false,
    items: pickItems(state, tick).map((type) => ({ type, cost: items[type]?.cost ?? 0, sold: false })),
  });
  commodityOffers(state, tickEnd);
  record(state, 'merchant.visit');
}

type Effect = { amount?: number; ap_amount?: number; sp_amount?: number };

/** Heals the standing building in the worst condition. */
function repairKit(state: GameState, sp: number): void {
  const ratio = (b: GameState['buildings'][number]) => b.statusPoints / buildingById(b.buildingId).maxStatusPoints;
  const [worst] = state.buildings
    .filter((b) => b.level > 0)
    .sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId)
    .sort((a, b) => ratio(a) - ratio(b));
  if (!worst) return;
  worst.statusPoints = statusValue(Math.min(buildingById(worst.buildingId).maxStatusPoints, worst.statusPoints + sp));
}

function applyItem(state: GameState, type: string): void {
  const items = config.game.merchant.items as Partial<Record<string, Effect>>;
  const item = items[type] ?? {};
  if (type === 'repair_kit') repairKit(state, item.sp_amount ?? 30);
  if (type === 'trust_boost') state.trustEvents.push({ tick: state.tick + 1, type: 'merchant_trust_boost' });
  if (type === 'information') for (const tile of state.tiles) tile.isExplored = true;
  if (type === 'ap_flex') {
    const used = state.apUsed.tick === state.tick ? state.apUsed.amount : 0;
    state.apUsed = { tick: state.tick, amount: used - (item.ap_amount ?? 0) };
    liftDailyCap(state, item.ap_amount ?? 0);
  }
}

/** Buys one item of the visit that started on `visit`. */
export function buyItem(state: GameState, visit: number, type: string): void {
  const found = state.merchant.visits.find((v) => v.tickStart === visit);
  const item = found?.items.find((i) => i.type === type);
  if (!found || !item) throw new RuleError('merchant_item_not_found');
  if (item.sold) throw new RuleError('merchant_item_sold');
  if (state.tick < found.tickStart || state.tick > found.tickEnd) throw new RuleError('merchant_visit_over');
  const price = applyToPrice(item.cost, tradeAdvantage(state, 'merchant'));
  if (state.resources.credits < price) throw new RuleError('insufficient_credits');

  state.resources.credits -= price;
  applyItem(state, type);
  item.sold = true;
  record(state, 'trade.merchant_purchase', { item: type, cost: price });
}

export function openMerchant(state: GameState): void {
  const visit = state.merchant.visits.at(-1);
  if (visit) visit.visited = true;
}
