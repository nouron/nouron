// Port of MerchantService: Corvan's visits, the special inventory and the everyday trade.
import { config } from '../data.ts';
import type { GameState } from '../state.ts';
import { addOffer, offerKey, roll, SLOT_MERCHANT_BUY, SLOT_MERCHANT_LOT } from './cantina.ts';
import { levelOf } from './economy.ts';
import { BAR } from './ids.ts';
import { foodNeed } from './tick.ts';
import { consulRank } from './trade.ts';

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

/** Sol tick: Corvan arrives when a cantina stands and his time has come. */
export function merchantSol(state: GameState): void {
  const { tick } = state;
  const rules = config.game.merchant;
  if (levelOf(state, BAR) < 1 || tick < rules.first_appearance_min) return;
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
  state.events.push({ tick, event: 'merchant.visit', area: 'colony' });
}
