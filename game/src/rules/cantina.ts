// What the cantina creates on a Sol, and the running contracts.
import { config } from '../data.ts';
import { reduceSeed, seededInt } from '../rng.ts';
import type { GameState } from '../state.ts';
import { workingLevel } from './economy.ts';
import { BAR } from './ids.ts';
import { curveYield, knowledgeBlocker, knowledgeLevel, type KnowledgeKey } from './knowledge.ts';
import { consulRank } from './trade.ts';

export type Offer = GameState['cantina']['offers'][number];
type Encounter = GameState['cantina']['encounters'][number];

export type Concern = GameState['cantina']['concerns'][number];
export type Information = GameState['cantina']['informations'][number];

/** Regolith, compounds, organics. */
const TRADEABLE = [3, 4, 5] as const;
const CONCERN_CHARACTERS = [
  'smuggler',
  'information_broker',
  'mechanic',
  'doctor',
  'prospector',
  'mercenary',
  'founder',
  'preacher',
  'stranger',
];
/** Slots 0-49 of a Sol: cantina guests; 50-98: Corvan's lots; 99: Corvan's buy offer. */
export const SLOT_MERCHANT_LOT = 50;
export const SLOT_MERCHANT_BUY = 99;

/** Id-free key of an offer: creation Sol and slot. */
export const offerKey = (tick: number, slot: number): number => tick * 100 + slot;

/** One roll of the run's seed; the salt names the domain and the Sol. */
export const roll = (state: GameState, salt: number, min: number, max: number): number =>
  seededInt(reduceSeed(BigInt(state.seed)) + BigInt(salt), min, max);

const perLevel = <T>(table: Record<string, T>, level: number): T | undefined => table[String(level)];

/** True with `chance` for the roll of this salt. */
const happens = (state: GameState, salt: number, chance: number): boolean =>
  roll(state, salt, 0, 999) < Math.round(chance * 1000);

const oneOf = <T>(state: GameState, salt: number, list: readonly T[]): T => {
  const picked = list[roll(state, salt, 0, list.length - 1)];
  if (picked === undefined) throw new Error('empty list');
  return picked;
};

export function meet(state: GameState, slug: string, firstSeen?: number): void {
  const { relationships } = state.cantina;
  if (slug in config.characters && !relationships.some((r) => r.character === slug)) {
    relationships.push({ character: slug, level: 0, apSpent: 0, ...(firstSeen === undefined ? {} : { firstSeen }) });
  }
}

const selectable = (state: GameState, keys: readonly string[]): boolean =>
  keys.some((key) => knowledgeBlocker(state, config.knowledge[key as KnowledgeKey].id) === null);

/** Base terms of one guest offer: mostly barter, rarely a buyer for Regolith. */
function guestTerms(state: GameState, seed: number): [number, number, number, number] {
  const { bar } = config.game;
  const prices: Record<string, number> = bar.base_prices;
  const price = (id: number) => prices[String(id)] ?? 40;
  if (roll(state, seed + 20, 0, 99) < bar.regolith_sell_offer_chance_pct) {
    const give = roll(state, seed + 8, 2, 6) * 5;
    const raw = price(3) * (1 + (roll(state, seed + 9, -10, 10) / 100) * (bar.price_variance / 0.2));
    return [3, give, 1, Math.max(1, Math.round(Math.max(0.01, raw) * give))];
  }
  const giveId = oneOf(state, seed + 4, TRADEABLE);
  let getId = oneOf(state, seed + 5, TRADEABLE);
  if (getId === giveId) getId = TRADEABLE[(roll(state, seed + 5, 0, 2) + 1) % 3] ?? 3;
  const give = roll(state, seed + 6, 2, 6) * 5;
  return [giveId, give, getId, Math.max(1, Math.round((price(giveId) * give) / price(getId)))];
}

export function addOffer(
  state: GameState,
  rollKey: number,
  fromMerchant: boolean,
  expiresTick: number,
  [giveResourceId, giveAmount, getResourceId, getAmount]: [number, number, number, number],
): void {
  state.cantina.offers.push({
    rollKey,
    fromMerchant,
    giveResourceId,
    giveAmount,
    getResourceId,
    getAmount,
    expiresTick,
    accepted: false,
    negotiated: false,
  });
}

function guestOffers(state: GameState, level: number): void {
  const { tick } = state;
  const { bar } = config.game;
  state.cantina.offers = state.cantina.offers.filter((o) => o.accepted || o.expiresTick > tick);
  const [min = 0, max = 1] = bar.guest_count[consulRank(state)] ?? [];
  const wanted = roll(state, 997 + tick * 31, min, max);
  if (wanted < 1) return;

  const slotBonus = curveYield(config.knowledge.trade.bar_offer_boost_per_lv, knowledgeLevel(state, 'trade'));
  // Corvan's offers have their own budget.
  const active = state.cantina.offers.filter((o) => !o.accepted && o.expiresTick > tick && !o.fromMerchant).length;
  const free = (perLevel<number>(bar.level_max_concurrent, level) ?? 2) + slotBonus - active;
  const expires = tick + (perLevel<number>(bar.level_offer_duration, level) ?? bar.offer_duration);
  for (let i = 0; i < Math.min(wanted, free); i++) {
    addOffer(state, offerKey(tick, i), false, expires, guestTerms(state, 1009 + tick * 127 + i * 37));
  }
}

export const openEncounter = (tick: number) => (e: Encounter) => (e.accepted ? !e.resolved : e.expiresTick > tick);

/** One shared slot for wager, auction and contract. True when a new one appeared. */
function encounter(state: GameState, level: number): boolean {
  const { tick, cantina } = state;
  const rules = config.game.bar.encounter;
  cantina.encounters = cantina.encounters.filter((e) => e.accepted || e.expiresTick > tick);
  if (cantina.encounters.some(openEncounter(tick))) return false;
  if (!happens(state, 613 + tick * 47, perLevel<number>(rules.spawn_chance_per_level, level) ?? 0)) return false;

  const type = oneOf(state, 883 + tick * 71, ['wager', 'auction', 'contract'] as const);
  const at = (table: Record<string, number>) => perLevel<number>(table, level) ?? 0;
  const terms = {
    wager: {
      giveResourceId: rules.wager.stake_resource_id,
      giveAmount: at(rules.wager.stake_amount_per_level),
      winChance: rules.wager.win_chance,
      creditsAmount: at(rules.wager.payout_credits_per_level),
      durationTicks: null,
    },
    auction: {
      giveResourceId: rules.auction.give_resource_id,
      giveAmount: at(rules.auction.give_amount_per_level),
      winChance: null,
      creditsAmount: at(rules.auction.payout_credits_per_level),
      durationTicks: null,
    },
    contract: {
      giveResourceId: null,
      giveAmount: null,
      winChance: null,
      creditsAmount: at(rules.contract.credits_per_tick_per_level),
      durationTicks: rules.contract.duration_ticks,
    },
  }[type];
  cantina.encounters.push({
    createdTick: tick,
    type,
    ...terms,
    expiresTick: tick + rules.offer_duration,
    accepted: false,
    resolved: false,
    endsTick: null,
  });
  return true;
}

/** A character asks for help, on Sols without a new encounter. */
function concern(state: GameState, level: number): void {
  const { tick, cantina } = state;
  const rules = config.game.bar.concern;
  cantina.concerns = cantina.concerns.filter((c) => c.resolved || c.expiresTick > tick);
  if (cantina.concerns.some((c) => !c.resolved && c.expiresTick > tick)) return;
  if (!happens(state, 4021 + tick * 59, perLevel<number>(rules.spawn_chance_per_level, level) ?? 0)) return;

  const weights: Partial<Record<string, number>> = rules.character_weights;
  const eligible = CONCERN_CHARACTERS.flatMap((slug) => {
    const weight = weights[slug] ?? 0;
    // Sarka brings a knowledge boost: not drawn while no knowledge can take it.
    if (slug === 'mechanic' && !selectable(state, Object.keys(config.knowledge))) return [];
    const recent = cantina.concerns.some(
      (c) => c.slug === slug && tick - c.createdTick < rules.character_cooldown_sols,
    );
    return recent ? [] : Array<string>(weight).fill(slug);
  });
  if (eligible.length === 0) return;
  cantina.concerns.push({
    slug: oneOf(state, 4523 + tick * 83, eligible),
    createdTick: tick,
    expiresTick: tick + rules.offer_duration,
    resolved: false,
  });
}

/** Outcomes a figure can still offer: each mechanical one once per run, the narrative ones always. */
function informationOutcomes(state: GameState, slug: 'veteran' | 'ai_researcher'): string[] {
  const { used } = state.cantina;
  const rules = config.game.bar.information_pool;
  const veteran = slug === 'veteran';
  const boostTargets = veteran ? rules.veteran.knowledge_choices : [rules.ai_researcher.knowledge_target];
  const outcomes: string[] = [];
  if (veteran ? !used.drillBuffer : !used.navDiscount) outcomes.push(veteran ? 'drill_buffer' : 'nav_discount');
  if (!(veteran ? used.veteranKnowledge : used.researcherKnowledge) && selectable(state, boostTargets)) {
    outcomes.push('knowledge_boost');
  }
  return [...outcomes, 'narrative_1', 'narrative_2'];
}

/** Deva and Lenn roll every Sol, independent of the other slots. */
function information(state: GameState): void {
  const { tick, cantina } = state;
  const rules = config.game.bar.information_pool;
  cantina.informations = cantina.informations.filter((c) => c.resolved || c.expiresTick > tick);
  if (cantina.informations.some((c) => !c.resolved && c.expiresTick > tick)) return;
  if (!happens(state, 9137 + tick * 251, rules.spawn_chance_per_tick)) return;

  const slug = happens(state, 6199 + tick * 271, rules.character_split) ? 'veteran' : 'ai_researcher';
  cantina.informations.push({
    slug,
    outcome: oneOf(state, 8293 + tick * 293, informationOutcomes(state, slug)),
    createdTick: tick,
    expiresTick: tick + rules.offer_duration,
    resolved: false,
  });
}

/** Figure who only tells something today; the same roll all Sol. */
export function storyFigure(state: GameState): string | null {
  const { chance, slugs } = config.game.bar.story_encounter;
  if (slugs.length === 0 || !happens(state, 5099 + state.tick * 233, chance)) return null;
  return oneOf(state, 3169 + state.tick * 149, slugs);
}

/** Sol tick: new guests and events, then the running contracts pay. */
export function cantinaSol(state: GameState): void {
  const level = workingLevel(state, BAR);
  if (level >= 1) {
    guestOffers(state, level);
    if (!encounter(state, level)) concern(state, level);
    information(state);
    const story = storyFigure(state);
    // Being there makes an acquaintance; the codex opens only for helping (resolveConcern).
    if (story !== null) meet(state, story, state.tick);
  }
  for (const e of state.cantina.encounters) {
    if (e.type !== 'contract' || !e.accepted || e.resolved || e.endsTick === null || e.endsTick < state.tick) continue;
    state.resources.credits += e.creditsAmount;
    if (state.tick >= e.endsTick) e.resolved = true;
  }
}
