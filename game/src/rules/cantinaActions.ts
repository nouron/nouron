// What the player does with cantina figures, including the gates for each action.
import { RuleError } from '../action.ts';
import { config } from '../data.ts';
import { record } from '../events.ts';
import { unlockCodex } from './codex.ts';
import { reduceSeed, seededInt } from '../rng.ts';
import type { GameState } from '../state.ts';
import { apAvailable, spendAp } from './ap.ts';
import { type Concern, type Information, meet, type Offer, roll, storyFigure } from './cantina.ts';
import { levelOf } from './economy.ts';
import { grantFreeShip } from './hangar.ts';
import { BAR } from './ids.ts';
import { curveYield, dailySpent, investBonus, knowledgeBlocker, knowledgeLevel, recordDaily } from './knowledge.ts';
import { RESOURCE_KEYS } from './levelDown.ts';
import { present, presentCharacters } from './presence.ts';
import { foodNeed } from './tick.ts';
import { applyToAmount, consulRank, tradeAdvantage } from './trade.ts';
import { booked } from './ledger.ts';

const CREDITS = 1;
const BARTENDER = 'bartender';

function fail(code: string): never {
  throw new RuleError(code);
}

const stockKey = (resourceId: number) =>
  resourceId === CREDITS ? 'credits' : (RESOURCE_KEYS.get(resourceId as 3) ?? fail('unknown_resource'));

const stock = (state: GameState, resourceId: number): number => state.resources[stockKey(resourceId)];

const gain = (state: GameState, resourceId: number, amount: number, tag: string): void => {
  const key = stockKey(resourceId);
  state.resources[key] += amount;
  if (key === 'regolith') booked(tag, amount);
};

function needAp(state: GameState, cost: number, error: string): void {
  if (cost > 0 && apAvailable(state) < cost) fail(error);
}

function payAp(state: GameState, cost: number): void {
  if (cost > 0) spendAp(state, cost);
}

/** An offer the player may still act on. */
function openOffer(state: GameState, rollKey: number): Offer {
  const offer = state.cantina.offers.find((o) => o.rollKey === rollKey) ?? fail('bar_offer_not_found');
  if (!present(state, offer.fromMerchant ? 'merchant' : `offer_${String(rollKey)}`)) fail('not_present');
  if (offer.accepted) fail('bar_offer_already_accepted');
  return offer;
}

/** Every sale for Credits (Corvan's lots, a guest's Regolith): no Handelsvorteil, no negotiation. */
export const fixedPrice = (offer: Offer): boolean =>
  config.game.bar.trade_terms.fixed_price_offers && offer.getResourceId === CREDITS;

/** What a negotiation adds to the goods; an earned success keeps at least the first rank's value. */
const negotiationBonus = (state: GameState): number =>
  config.game.bar.negotiate_bonus[Math.max(1, consulRank(state))] ?? 0;

/** The goods the offer pays out right now. */
export function getAmount(state: GameState, offer: Offer): number {
  if (fixedPrice(offer)) return offer.getAmount;
  const bonus = offer.negotiated ? Math.round(negotiationBonus(state) * 10000) : 0;
  return applyToAmount(offer.getAmount, tradeAdvantage(state, 'bar') + bonus);
}

export function acceptOffer(state: GameState, rollKey: number, characterSlug: string | null): void {
  const offer = openOffer(state, rollKey);
  if (offer.expiresTick <= state.tick) fail('bar_offer_expired');
  // A negotiated offer was already paid for in AP.
  const cost = offer.negotiated ? 0 : config.game.bar.ap_cost_accept;
  needAp(state, cost, 'bar_offer_insufficient_ap');
  const amount = getAmount(state, offer);
  const balance = stock(state, offer.giveResourceId);
  if (balance < offer.giveAmount) fail('bar_offer_insufficient_resources');
  const rules = config.game.merchant.commodity;
  // The colonists' food is not for sale.
  if (offer.fromMerchant && offer.giveResourceId === rules.sell_resource_id) {
    if (balance - offer.giveAmount < rules.sell_reserve_multiplier * foodNeed(state)) fail('bar_offer_reserve_floor');
  }
  gain(state, offer.giveResourceId, -offer.giveAmount, offer.fromMerchant ? 'merchant_sell' : 'cantina_sell');
  gain(state, offer.getResourceId, amount, offer.fromMerchant ? 'merchant_buy' : 'cantina_guest');
  offer.accepted = true;
  payAp(state, cost);
  if (characterSlug !== null) {
    const characters: Partial<Record<string, { game_role?: string }>> = config.characters;
    if (characters[characterSlug]?.game_role === 'bar_trade') unlockCodex(state, characterSlug);
    meet(state, characterSlug);
  }
  record(state, 'trade.bar_accepted', {
    give_resource_id: offer.giveResourceId,
    give_amount: offer.giveAmount,
    get_resource_id: offer.getResourceId,
    get_amount: amount,
  });
}

/** Success chance in percent. */
export function negotiateChance(state: GameState): number {
  const rank = consulRank(state);
  const curve: Record<string, number> = config.knowledge.trade.negotiate_chance_bonus_per_lv;
  const base = Math.round((config.game.bar.negotiate_success_chance[rank] ?? 0) * 100);
  const bonus = rank > 0 ? curveYield(curve, knowledgeLevel(state, 'trade')) : 0;
  return Math.min(base + bonus, Math.round(config.game.bar.trade_terms.negotiate_chance_max * 100));
}

/** A failed negotiation is not an error: the AP are spent and the offer is closed. */
export function negotiate(state: GameState, rollKey: number): void {
  const offer = openOffer(state, rollKey);
  if (offer.negotiated) fail('bar_offer_already_negotiated');
  if (offer.expiresTick <= state.tick) fail('bar_offer_expired');
  if (fixedPrice(offer)) fail('bar_offer_not_negotiable');
  if (consulRank(state) < 1) fail('bar_offer_no_consul');
  const cost = config.game.bar.ap_cost_negotiate;
  needAp(state, cost, 'bar_offer_insufficient_ap');
  if (stock(state, offer.giveResourceId) < offer.giveAmount) fail('bar_offer_insufficient_resources');

  const success = roll(state, offer.rollKey * 7919 + state.tick * 131, 0, 99) < negotiateChance(state);
  payAp(state, cost);
  if (!success) {
    offer.accepted = true; // closed; it stays in the list so the other guests keep their spots
    return;
  }
  offer.negotiated = true;
  record(state, 'trade.bar_negotiated');
}

export function acceptEncounter(state: GameState, createdTick: number): void {
  const encounter =
    state.cantina.encounters.find((e) => e.createdTick === createdTick) ?? fail('bar_encounter_not_found');
  if (!present(state, `encounter_${String(createdTick)}`)) fail('not_present');
  if (encounter.accepted) fail('bar_encounter_already_accepted');
  if (encounter.expiresTick <= state.tick) fail('bar_encounter_expired');
  const cost = config.game.bar.encounter.ap_cost_accept;
  needAp(state, cost, 'bar_encounter_insufficient_ap');
  const { giveResourceId, giveAmount } = encounter;
  if (giveResourceId !== null && stock(state, giveResourceId) < (giveAmount ?? 0)) {
    fail('bar_encounter_insufficient_resources');
  }

  payAp(state, cost);
  if (giveResourceId !== null) {
    const tag = encounter.type === 'wager' ? 'wager' : `cantina_${encounter.type}`;
    gain(state, giveResourceId, -(giveAmount ?? 0), tag);
  }
  encounter.accepted = true;
  if (encounter.type === 'contract') {
    encounter.endsTick = state.tick + (encounter.durationTicks ?? 0);
  } else {
    const won =
      encounter.type === 'auction' ||
      roll(state, encounter.expiresTick * 7351 + state.tick * 211, 0, 999) <
        Math.round((encounter.winChance ?? 0) * 1000);
    if (won) state.resources.credits += encounter.creditsAmount;
    encounter.resolved = true;
    const host = encounter.type === 'wager' ? 'gambler' : 'scrap_dealer';
    unlockCodex(state, host);
    meet(state, host);
  }
  record(state, `trade.bar_encounter_${encounter.type}`);
}

function voucher(state: GameState, amount: number, expiresTick: number | null): void {
  state.cantina.vouchers.push({ amount, expiresTick, consumed: false });
}

/**
 * What the character gives back. The rolls hang on the concern's own seed (run seed and its Sol), so
 * reloading does not reroll.
 */
function outcome(state: GameState, concern: Concern, knowledgeId: number | null, stake: number): void {
  const rules = config.game.bar.concern;
  const seed = concernSeed(state, concern);
  const tick = BigInt(state.tick);
  const success = concernSucceeds(state, concern);

  switch (concern.slug) {
    case 'smuggler':
      grantFreeShip(state, rules.smuggler.ship_id);
      break;
    case 'information_broker':
      voucher(state, rules.information_broker.discount_ap, null);
      break;
    case 'mechanic':
      if (knowledgeId !== null) investBonus(state, knowledgeId, rules.mechanic.ap_bonus, 'mechanic');
      break;
    case 'doctor': {
      const amounts: Partial<Record<string, number>> = rules.doctor.compounds_amount_per_level;
      state.resources.compounds += amounts[String(Math.max(1, levelOf(state, BAR)))] ?? 0;
      break;
    }
    case 'prospector': {
      const { regolith_min: min, regolith_max: max } = rules.prospector;
      const found = success ? seededInt(seed * 2n + tick * 3n, min, max) : 0;
      state.resources.regolith += found;
      booked('cantina_concern', found);
      break;
    }
    case 'mercenary': {
      const { credits_min: min, credits_max: max } = rules.mercenary;
      state.resources.credits += seededInt(seed * 5n + tick * 7n, min, max);
      break;
    }
    case 'founder': {
      const { discount_ap: amount, voucher_expires_sols: sols } = rules.founder;
      if (success) voucher(state, amount, state.tick + sols);
      break;
    }
    case 'preacher':
      state.trustEvents.push({
        tick: state.tick + 1,
        type: success ? 'story_concern_resolved' : 'story_concern_failed',
      });
      break;
    case 'stranger': {
      state.resources.compounds -= stake;
      const { payout_min: min, payout_max: max } = rules.stranger;
      if (success) state.resources.credits += seededInt(seed * 17n + tick * 19n, min, max);
      break;
    }
  }
}

/** Whether the character's request works out on this Sol. */
export function concernSucceeds(state: GameState, concern: Concern): boolean {
  const chances: Partial<Record<string, number>> = config.game.bar.concern.success_chance;
  const roll = seededInt(concernSeed(state, concern) * 6113n + BigInt(state.tick) * 191n, 0, 999);
  return roll < Math.round((chances[concern.slug] ?? 0) * 1000);
}

const concernSeed = (state: GameState, concern: Concern): bigint =>
  reduceSeed(BigInt(state.seed)) + BigInt(concern.createdTick);

/** Compounds the nameless figure wants up front; the others ask for nothing but AP. */
export function concernStake(state: GameState, concern: Concern): number {
  if (concern.slug !== 'stranger') return 0;
  const { stake_min: min, stake_max: max } = config.game.bar.concern.stranger;
  return seededInt(concernSeed(state, concern) * 11n + BigInt(state.tick) * 13n, min, max);
}

export function resolveConcern(state: GameState, createdTick: number, knowledgeId: number | null): void {
  const concern = state.cantina.concerns.find((c) => c.createdTick === createdTick) ?? fail('bar_concern_not_found');
  if (!present(state, `concern_${String(createdTick)}`)) fail('not_present');
  if (concern.resolved) fail('bar_concern_already_resolved');
  if (concern.expiresTick <= state.tick) fail('bar_concern_expired');
  const { slug } = concern;
  if (slug === 'mechanic') {
    if (knowledgeId === null) fail('knowledge_id_required');
    if (knowledgeBlocker(state, knowledgeId) !== null) fail('knowledge_not_selectable');
  }
  const rules = config.game.bar.concern;
  const costs: Partial<Record<string, number>> = rules.ap_cost;
  const cost = costs[slug] ?? 0;
  needAp(state, cost, 'bar_concern_insufficient_ap');
  // The stranger's stake is checked before the AP are spent.
  const stake = concernStake(state, concern);
  if (state.resources.compounds < stake) fail('bar_concern_insufficient_resources');
  payAp(state, cost);
  outcome(state, concern, knowledgeId, stake);
  concern.resolved = true;
  if (['founder', 'preacher', 'stranger'].includes(slug)) unlockCodex(state, slug);
  meet(state, slug);
}

const informationRules = () => config.game.bar.information_pool;

const knowledgeIds = (keys: readonly string[]): number[] =>
  keys.map((key) => config.knowledge[key as keyof typeof config.knowledge].id);

export function resolveInformation(state: GameState, createdTick: number, knowledgeId: number | null): void {
  const found: Information =
    state.cantina.informations.find((i) => i.createdTick === createdTick) ?? fail('bar_information_not_found');
  if (!present(state, `information_${String(createdTick)}`)) fail('not_present');
  if (found.resolved) fail('bar_information_already_resolved');
  if (found.expiresTick <= state.tick) fail('bar_information_expired');

  const rules = informationRules();
  const veteran = found.slug === 'veteran';
  const [lenn = 0] = knowledgeIds([rules.ai_researcher.knowledge_target]);
  const chosen = knowledgeIds(rules.veteran.knowledge_choices).find((id) => id === knowledgeId) ?? null;
  const target = veteran ? chosen : lenn;
  const boost = found.outcome === 'knowledge_boost';
  if (boost && target === null) fail('knowledge_id_required');
  // A boost into a knowledge that cannot take it is refused and stays unused.
  if (boost && target !== null && knowledgeBlocker(state, target) !== null) fail('knowledge_not_selectable');

  const { used } = state.cantina;
  if (found.outcome === 'drill_buffer') {
    state.cantina.drillBufferActive = true;
    used.drillBuffer = true;
  } else if (found.outcome === 'nav_discount') {
    state.cantina.navVoucherActive = true;
    used.navDiscount = true;
  } else if (boost && target !== null) {
    investBonus(state, target, (veteran ? rules.veteran : rules.ai_researcher).knowledge_boost_ap, found.slug);
    if (veteran) used.veteranKnowledge = true;
    else used.researcherKnowledge = true;
  }
  found.resolved = true;
  unlockCodex(state, found.slug);
  meet(state, found.slug);
}

export type StoryFigure = keyof GameState['cantina']['story']['left'];

/** The story figure of the Sol answers: a story or, once somebody knows the colony, its help. Decided by the seed. */
export function askStory(state: GameState): void {
  const slug = storyFigure(state) as StoryFigure | null;
  if (slug === null) fail('bar_information_not_found');
  if (!present(state, `story_${slug}`)) fail('not_present');
  const { story } = state.cantina;
  if (story.asked?.tick === state.tick) fail('bar_information_already_resolved');

  const { help } = config.game.bar.story_encounter;
  const level = state.cantina.relationships.find((r) => r.character === slug)?.level ?? 0;
  const open =
    level >= help.min_level && !story.helped.includes(slug) && (slug !== 'stranger' || state.ships.length > 0);
  const helped = open && roll(state, 2741 + state.tick * 311, 0, help.stories) === 0;
  story.asked = { tick: state.tick, helped };
  if (!helped) return;
  story.helped.push(slug);
  story.left[slug] += help[slug];
}

/** Cantina level a conversation of this many AP needs. */
function requiredLevel(ap: number): number {
  const options = Object.entries(config.path_depth.conversation_options).sort(([, a], [, b]) => a - b);
  const [key] = options.find(([, cost]) => cost >= ap) ?? options.at(-1) ?? [''];
  const levels: Partial<Record<string, number>> = config.path_depth.conversation_option_cantina_level;
  return levels[key] ?? 1;
}

/** One conversation per character and Sol, paid in one of the option sizes. */
export function converse(state: GameState, character: string, ap: number): void {
  const rules = config.path_depth;
  if (!Number.isInteger(ap) || ap < 1) fail('invalid_ap');
  if (!Object.values<number>(rules.conversation_options).includes(ap)) fail('invalid_option');
  const known = state.cantina.relationships.find((r) => r.character === character);
  if (!(character in config.characters)) fail('unknown_entity');
  // Only somebody who sits in the cantina today, met before or not (owner 2026-12-24).
  if (character !== BARTENDER && !presentCharacters(state).includes(character)) fail('not_present');
  const level = known?.level ?? 0;
  if (level >= rules.max_level) fail('max_level');
  if (levelOf(state, BAR) < requiredLevel(ap)) fail('conversation_option_locked');
  const key = `conversation:${character}`;
  if (dailySpent(state, key) > 0) fail('conversation_done_today');
  if (ap > rules.conversation_ap_cap_per_sol.base) fail('conversation_ap_cap');
  if (apAvailable(state) < ap) fail('insufficient_ap');

  spendAp(state, ap);
  recordDaily(state, key, ap);
  const row = known ?? { character, level: 0, apSpent: 0 };
  if (!known) state.cantina.relationships.push(row);
  const needed: Partial<Record<string, number>> = rules.levelup_ap.character;
  row.apSpent += ap;
  if (row.apSpent >= (needed[String(row.level + 1)] ?? 0)) {
    row.level += 1;
    row.apSpent = 0;
  }
  record(state, 'colony.pathdepth_invested', {
    kind: 'character',
    key: character,
    ap_spend: ap,
    level: row.level,
    leveled_up: row.level > level,
  });
}

/** Tomas gives advice every few Sols, free of AP, straight into a knowledge. */
export function talkToBartender(state: GameState, knowledgeId: number): void {
  const level = state.cantina.relationships.find((r) => r.character === BARTENDER)?.level ?? 0;
  const every: Partial<Record<string, number>> = config.game.bartender.advice_every_sols_by_relationship_level;
  const sols = every[String(level)];
  if (sols === undefined) fail('relationship_too_low');
  const { bartender } = state.cantina;
  if (bartender.lastTick !== null && bartender.lastTick + Math.max(1, sols) > state.tick) fail('cooldown_active');
  if (knowledgeBlocker(state, knowledgeId) !== null) fail('knowledge_not_selectable');

  bartender.adviceCount += 1;
  bartender.lastTick = state.tick;
  investBonus(state, knowledgeId, config.game.bartender.ap_bonus, BARTENDER);
}
