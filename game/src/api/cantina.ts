// The cantina screen (BarController, its presenters) with the merchant and the conversations.
// Ids the screen sends back: an offer's roll key, the Sol an encounter, concern, information or visit
// appeared on, and for a merchant item the visit's Sol * 10 + its position.
import { buildingById, config } from '../data.ts';
import { isLocked } from '../rules/ap.ts';
import { openEncounter, type Offer, roll, storyFigure } from '../rules/cantina.ts';
import { concernStake, fixedPrice, getAmount, negotiateChance } from '../rules/cantinaActions.ts';
import { levelOf, standsBroken, workingLevel } from '../rules/economy.ts';
import { BAR, SCIENCELAB, TRADING_POST } from '../rules/ids.ts';
import {
  type BonusResult,
  curveYield,
  dailySpent,
  knowledgeBlocker,
  knowledgeLevel,
  knowledgeProgress,
  type KnowledgeKey,
} from '../rules/knowledge.ts';
import { OFFER_SPOTS, presentCharacters, seat, spotCharacter } from '../rules/presence.ts';
import { crc32, reduceSeed } from '../rng.ts';
import { applyToAmount, applyToPrice, consulRank, tradeAdvantage } from '../rules/trade.ts';
import type { GameState } from '../state.ts';
import { type Line, pickLine, runsOf } from './cantinaLines.ts';
import type { Texts, Translate } from './i18n.ts';
import type { Profile } from './session.ts';
import type { Ctx, Res, Routes } from './index.ts';
import { knowledgeEffects } from './gains.ts';
import { roughProgress } from './techtree.ts';

export type Fields = Record<string, unknown>;
type Channel = 'bar' | 'merchant';
export const CREDITS = 1;
const MINUS = '−';
const ROMAN: Partial<Record<string, string>> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' };
const roman = (n: number): string => ROMAN[String(n)] ?? String(n);
const characters: Partial<Record<string, { name?: string | null; role?: string }>> = config.characters;
const seedText = (state: GameState): string => reduceSeed(BigInt(state.seed)).toString();
/** PHP writes an empty map as a list. */
const map = <V>(entries: [string | number, V][]): Record<string, V> | [] =>
  entries.length > 0 ? Object.fromEntries(entries) : [];

function textAt(texts: Texts, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (node as Texts | undefined)?.[part], texts);
}

// ---------------------------------------------------------------- trade advantage

function sources(state: GameState, channel: Channel, fixed: boolean) {
  if (fixed) return [];
  const post = config.buildings.tradingPost;
  const postLevel = workingLevel(state, TRADING_POST);
  const curve: Record<string, number> = config.knowledge.trade.trade_price_bonus_per_lv;
  const postBp = postLevel >= (channel === 'bar' ? 1 : 2) ? Math.round(post.merchant_price_bonus * 10000) : 0;
  const points = [
    ...(channel === 'bar'
      ? [{ key: 'consul', bp: Math.round((config.game.bar.trader_discount[consulRank(state)] ?? 0) * 10000) }]
      : []),
    { key: 'trading_post', bp: postBp },
    { key: 'trade_knowledge', bp: curveYield(curve, knowledgeLevel(state, 'trade')) * 100 },
  ];
  return points;
}

function advantage(state: GameState, channel: Channel, fixed = false) {
  const points = sources(state, channel, fixed);
  const sum = points.reduce((total, p) => total + p.bp, 0);
  const cap = Math.round(config.game.bar.trade_terms.silent_cap[channel] * 10000);
  const total = Math.min(sum, cap);
  return {
    channel,
    sources: points.map(({ key, bp }) => ({
      key,
      label_key: `colony.trade_source_${key}`,
      value: bp / 10000,
      percent: Math.trunc(bp / 100),
    })),
    total: total / 10000,
    total_percent: Math.trunc(total / 100),
    capped: sum > cap,
  };
}

function presentAdvantage(state: GameState, data: ReturnType<typeof advantage>, t: Translate) {
  const { channel } = data;
  const sign = channel === 'bar' ? '+' : MINUS;
  const rank = consulRank(state);
  const level = knowledgeLevel(state, 'trade');
  const postLevel = workingLevel(state, TRADING_POST);
  const label = (key: string): [string, string] =>
    key === 'consul'
      ? [t('colony.trade_line_consul', { rank }), t('colony.trade_short_consul', { rank })]
      : key === 'trading_post'
        ? [t('colony.trade_line_trading_post', { tier: roman(postLevel) }), t('colony.trade_short_trading_post')]
        : [t('colony.trade_line_trade_knowledge', { level }), t('colony.trade_short_trade_knowledge', { level })];
  const lines = data.sources
    .filter((s) => s.percent > 0)
    .map((s) => {
      const [long, short] = label(s.key);
      return {
        key: s.key,
        label: long,
        short: `${short} ${sign}${String(s.percent)}`,
        percent: s.percent,
        percent_text: `${sign}${String(s.percent)} %`,
      };
    });
  const totalText = `${sign}${String(data.total_percent)} %`;
  const sourcesText = lines.map((l) => l.short).join(', ');
  const hints: string[] = [];
  if (data.sources.some((s) => s.key === 'consul') && rank === 0) {
    hints.push(
      t('colony.trade_hint_no_consul', {
        rank: t('advisors.dialog_rank_junior'),
        percent: Math.round((config.game.bar.trader_discount[1] ?? 0) * 100),
      }),
    );
  }
  const post = data.sources.find((s) => s.key === 'trading_post');
  if (post && post.percent <= 0) {
    const percent = Math.round(config.buildings.tradingPost.merchant_price_bonus * 100);
    const cc = buildingById(TRADING_POST).requiredBuildingLevel ?? 0;
    if (standsBroken(state, TRADING_POST)) hints.push(t('colony.trade_hint_trading_post_broken', { percent }));
    else if (channel !== 'bar') hints.push(t('colony.trade_hint_trading_post_tier', { tier: roman(2), percent }));
    else hints.push(t('colony.trade_hint_trading_post_bar', { cc, percent }));
  }
  return {
    channel,
    total_percent: data.total_percent,
    total_text: totalText,
    sign,
    lines,
    sources_text: sourcesText,
    summary:
      data.total_percent > 0
        ? t(channel === 'bar' ? 'colony.trade_advantage_header' : 'colony.trade_price_advantage_line', {
            total: totalText,
            sources: sourcesText,
          })
        : null,
    hints,
  };
}

// ---------------------------------------------------------------- offers

export function terms(state: GameState, offer: Offer) {
  const fixed = fixedPrice(offer);
  const negotiated = !fixed && offer.negotiated;
  const bar = advantage(state, 'bar', fixed);
  const bp = Math.round(bar.total * 10000);
  const bonus = fixed ? 0 : (config.game.bar.negotiate_bonus[Math.max(1, consulRank(state))] ?? 0);
  return {
    give_resource_id: offer.giveResourceId,
    give_amount: offer.giveAmount,
    get_resource_id: offer.getResourceId,
    get_amount: getAmount(state, offer),
    base_give_amount: offer.giveAmount,
    base_get_amount: offer.getAmount,
    fixed_price: fixed,
    negotiated,
    negotiation_bonus: negotiated ? bonus : 0,
    negotiation_bonus_offered: bonus,
    get_amount_if_negotiated:
      fixed || negotiated ? null : applyToAmount(offer.getAmount, bp + Math.round(bonus * 10000)),
    advantage: bar,
  };
}

function chance(state: GameState) {
  const rank = consulRank(state);
  const curve: Record<string, number> = config.knowledge.trade.negotiate_chance_bonus_per_lv;
  const base = Math.round((config.game.bar.negotiate_success_chance[rank] ?? 0) * 100);
  const bonus = rank > 0 ? curveYield(curve, knowledgeLevel(state, 'trade')) : 0;
  const total = negotiateChance(state);
  return { rank, base, bonus, total, capped: base + bonus > total };
}

const RESOURCE_LABELS: Partial<Record<string, string>> = {
  1: 'res_credits',
  3: 'res_regolith',
  4: 'res_werkstoffe',
  5: 'res_organika',
};

function dialog(state: GameState, x: ReturnType<typeof terms>, t: Translate) {
  const label = (id: number): string => {
    const key = RESOURCE_LABELS[String(id)];
    return key ? t(`resources.${key}`) : '?';
  };
  const c = chance(state);
  const { fixed_price: fixed, negotiated, base_get_amount: baseGet } = x;
  const amountSafe = negotiated ? applyToAmount(baseGet, Math.round(x.advantage.total * 10000)) : x.get_amount;
  const amountNegotiated = negotiated ? x.get_amount : x.get_amount_if_negotiated;
  const canNegotiate = !fixed && !negotiated && c.rank > 0;
  const plusSafe = amountSafe - baseGet;
  const bonusAmount = amountNegotiated === null ? null : amountNegotiated - amountSafe;
  const percent = fixed || (c.rank === 0 && !negotiated) ? null : Math.round(x.negotiation_bonus_offered * 100);
  const credits = x.give_resource_id === CREDITS;
  return {
    fixed_price: fixed,
    negotiated,
    can_negotiate: canNegotiate,
    credits_give: credits,
    give_resource_id: x.give_resource_id,
    get_resource_id: x.get_resource_id,
    give_label: label(x.give_resource_id),
    get_label: label(x.get_resource_id),
    give_amount: x.give_amount,
    base_give: x.base_give_amount,
    base_get: baseGet,
    advantage: presentAdvantage(state, x.advantage, t),
    amount_safe: amountSafe,
    plus_safe: plusSafe,
    amount_negotiated: amountNegotiated,
    plus_negotiated: amountNegotiated === null ? null : amountNegotiated - baseGet,
    bonus_amount: bonusAmount,
    negotiation_percent: percent,
    chance: canNegotiate
      ? {
          total_percent: c.total,
          lose_percent: 100 - c.total,
          breakdown: c.capped
            ? t('colony.bar_offer_chance_total_only', { total: c.total })
            : c.bonus > 0
              ? t('colony.bar_offer_chance_breakdown', { total: c.total, rank: c.rank, base: c.base, bonus: c.bonus })
              : t('colony.bar_offer_chance_base_only', { total: c.total, rank: c.rank }),
        }
      : null,
    negotiation_sum:
      amountNegotiated !== null && percent !== null
        ? t('colony.bar_offer_negotiation_sum', {
            percent,
            base: baseGet,
            advantage: plusSafe,
            bonus: bonusAmount ?? 0,
            total: amountNegotiated,
            resource: label(x.get_resource_id),
          })
        : null,
    base_credits_text: credits
      ? t('colony.bar_offer_base_credits', {
          amount: baseGet,
          resource: label(x.get_resource_id),
          price: x.give_amount,
        })
      : null,
    price_stays_text: credits ? t('colony.bar_offer_price_stays', { price: x.give_amount }) : null,
    fixed_price_note: fixed
      ? t('colony.bar_offer_fixed_price_note', {
          amount: x.give_amount,
          resource: label(x.give_resource_id),
          credits: x.get_amount,
        })
      : null,
  };
}

// ---------------------------------------------------------------- knowledge bonus

const hasLab = (state: GameState): boolean => workingLevel(state, SCIENCELAB) > 0;

function presentBonus(state: GameState, result: BonusResult, t: Translate) {
  const progress = knowledgeProgress(state, result.knowledge_id);
  const band = roughProgress(progress.apSpent, progress.apForLevelup);
  const lab = hasLab(state);
  const key = result.knowledge_key;
  return {
    ...result,
    knowledge_name: key === null ? null : t(`techtree.knowledge_${key}`),
    has_lab: lab,
    ap_spend: lab ? progress.apSpent : null,
    ap_for_levelup: lab ? progress.apForLevelup : null,
    rough_progress: band,
    rough_progress_label: band === null ? null : t(`knowledge.rough_progress_${String(band)}`),
    effects:
      result.leveled_up && key !== null
        ? knowledgeEffects(key as KnowledgeKey, result.level - 1, t).effects.filter((e) => e.gain)
        : [],
    block_label: result.block_reason === null ? null : t(`knowledge.bonus_wait_${result.block_reason}`),
  };
}

/** The bonus the last action booked, as the screen shows it. */
export function bookedBonus(before: GameState, after: GameState, t: Translate) {
  const event = after.events.slice(before.events.length).find((e) => e.event.startsWith('knowledge.bonus_'));
  if (!event?.params) return null;
  const result: Fields = { ...event.params };
  delete result.source;
  return presentBonus(after, result as BonusResult, t);
}

function knowledgeOptions(state: GameState, t: Translate) {
  const lab = hasLab(state);
  return Object.entries(config.knowledge).map(([key, k]) => {
    const blocker = knowledgeBlocker(state, k.id);
    const { level, maxLevel, apSpent, apForLevelup } = knowledgeProgress(state, k.id);
    const step = roughProgress(apSpent, apForLevelup);
    // Exact numbers belong to the lab, as on the lab screen.
    const progress =
      level >= maxLevel
        ? t('knowledge.progress_level', { level })
        : lab
          ? t('knowledge.progress_exact', { level, max: maxLevel, spent: apSpent, needed: apForLevelup })
          : step !== null
            ? t('knowledge.progress_rough', { level, progress: t(`knowledge.rough_progress_${String(step)}`) })
            : t(level > 0 ? 'knowledge.progress_level' : 'knowledge.progress_none', level > 0 ? { level } : {});
    return {
      id: k.id,
      key,
      name: t(`techtree.knowledge_${key}`),
      progress,
      selectable: blocker === null,
      blocked_reason: blocker,
      blocked_label: blocker === null ? null : t(`knowledge.bonus_wait_${blocker}`),
    };
  });
}

// ---------------------------------------------------------------- characters

export function conversation(state: GameState, slug: string, t: Translate, texts: Texts) {
  const rules = config.path_depth;
  const row = state.cantina.relationships.find((r) => r.character === slug);
  const level = row?.level ?? 0;
  const needed: Partial<Record<string, number>> = rules.levelup_ap.character;
  const toNext = Math.max(0, (level >= rules.max_level ? 0 : (needed[String(level + 1)] ?? 0)) - (row?.apSpent ?? 0));
  const spent = dailySpent(state, `conversation:${slug}`);
  const base = rules.conversation_ap_cap_per_sol.base;
  const cap = { cap: base, spent, remaining: Math.max(0, base - spent) };
  const levels: Partial<Record<string, number>> = rules.conversation_option_cantina_level;
  const pick = (salt: string, size: number) => (crc32(`${seedText(state)}|${slug}|${salt}`) + state.tick) % size;
  const options =
    toNext <= 0
      ? []
      : Object.entries(rules.conversation_options).map(([key, cost]) => {
          const required = levels[key] ?? 1;
          const available = levelOf(state, BAR) >= required;
          const names = Object.values(
            (textAt(texts, `pathdepth.conversation_names.${key}`) ?? {}) as Record<string, string>,
          );
          let line: string | null = null;
          if (!available) {
            const own = textAt(texts, `pathdepth.option_locked_lines.${slug}`);
            const pool = own && Object.keys(own).length > 0 ? slug : 'default';
            const keys = Object.keys(textAt(texts, `pathdepth.option_locked_lines.${pool}`) ?? {});
            const chosen = keys[pick(`${key}|locked`, keys.length)];
            line =
              chosen === undefined
                ? 'pathdepth.error_conversation_option_locked'
                : `pathdepth.option_locked_lines.${pool}.${chosen}`;
          }
          return {
            key,
            name: names[pick(key, names.length)] ?? key,
            ap: cost,
            cost,
            wasted: Math.max(0, cost - toNext),
            capped: spent > 0 || cap.remaining < cost,
            available,
            requires_cantina_level: required,
            locked_line_key: line,
            locked_line: line === null ? null : t(line, { level: required }),
          };
        });
  return { cap, talked_today: spent > 0, to_next_level: toNext, options };
}

export function relationState(state: GameState, slug: string) {
  const rules = config.path_depth;
  const row = state.cantina.relationships.find((r) => r.character === slug);
  const level = row?.level ?? 0;
  const needed: Partial<Record<string, number>> = rules.levelup_ap.character;
  return {
    level,
    ap_spend: row?.apSpent ?? 0,
    ap_for_levelup: level >= rules.max_level ? 0 : (needed[String(level + 1)] ?? 0),
    level_cap: rules.max_level,
    met: slug === 'bartender' || row !== undefined,
    ap_cap: null,
    unlock_level: null,
    locked_until: null,
  };
}

function bartender(state: GameState, t: Translate) {
  const { level } = relationState(state, 'bartender');
  const every: Partial<Record<string, number>> = config.game.bartender.advice_every_sols_by_relationship_level;
  const raw = every[String(level)];
  const sols = raw === undefined ? null : Math.max(1, raw);
  const bonus = sols === null ? 0 : config.game.bartender.ap_bonus;
  const last = state.cantina.bartender.lastTick;
  const wait = last === null ? 0 : Math.max(0, last + (sols ?? 1) - state.tick);
  const today = state.events
    .filter(
      (e) =>
        e.tick === state.tick &&
        (e.event === 'knowledge.bonus_progress' || e.event === 'knowledge.bonus_breakthrough') &&
        e.params.source === 'bartender',
    )
    .at(-1);
  const talked = last === state.tick;
  return {
    relationship_level: level,
    ap_bonus: bonus,
    advice_every_sols: sols,
    advice_in_sols: wait,
    talked_today: talked,
    today_result:
      talked && today?.params
        ? presentBonus(state, { colony_id: 1, ...today.params } as unknown as BonusResult, t)
        : null,
    advice_open: bonus > 0 && wait === 0,
  };
}

function assignment(state: GameState) {
  const spots: Record<string, unknown> = {};
  for (const spot of Object.keys(config.cantina_hotspots)) {
    const slug = spotCharacter(state, spot);
    const character = slug === null ? undefined : characters[slug];
    if (slug !== null && character) spots[spot] = { slug, ...character };
  }
  return spots;
}

// ---------------------------------------------------------------- merchant

const activeVisit = (state: GameState) =>
  state.merchant.visits.find((v) => v.tickStart <= state.tick && v.tickEnd >= state.tick);

function forecast(state: GameState) {
  const rules = config.game.merchant;
  const rank = consulRank(state);
  const lead = rules.forecast_sols[rank] ?? 0;
  if (rank < 1 || lead < 1 || activeVisit(state) || levelOf(state, BAR) < 1) return null;
  const last = state.merchant.visits.at(-1);
  const anchor = last ? last.tickEnd : -1;
  const [min, max] = last
    ? [rules.interval_min, rules.interval_max]
    : [rules.first_appearance_min, rules.first_appearance_max];
  const scheduled = (last ? last.tickEnd : 0) + roll(state, 1009 + (anchor + 1) * 7919, min, max);
  const start = Math.max(scheduled, state.tick + 1);
  const sols = start - state.tick;
  if (sols > lead) return null;
  let categories: string[] | null = null;
  if (rank >= rules.forecast_inventory_min_rank) {
    const available = Object.keys(rules.items);
    const count = Math.min(rules.items_count, available.length);
    const picked = Array.from(
      { length: count },
      (_, i) => available.splice(roll(state, 997 + start * 31 + i * 127, 0, available.length - 1), 1)[0] ?? '',
    );
    const names: Partial<Record<string, string>> = rules.forecast_categories;
    const present = new Set(picked.map((type) => names[type] ?? type));
    categories = [...new Set([...Object.values(rules.forecast_categories), ...present])].filter((c) => present.has(c));
  }
  return { sols, tick: start, categories };
}

// ---------------------------------------------------------------- the screen

export const notFound: Res = { status: 404, body: { message: 'Not Found' } };
export const invalid: Res = { status: 422, body: { message: 'invalid', errors: {} } };

/** The wording of every spoken line the scene can need this Sol, by its base key. */
/** Today's talk with the figure who tells something: a hint for the player before it and its effect after it. */
export function storyTalk(state: GameState, t: Translate) {
  const slug = storyFigure(state);
  if (slug === null) return null;
  const { asked } = state.cantina.story;
  // Nobody knows the name of the stranger.
  const text = (key: string) =>
    slug === 'stranger'
      ? t(`colony.${key}_stranger`)
      : t(`colony.${key}`, { name: config.characters[slug as keyof typeof config.characters].name ?? '' });
  if (asked?.tick === state.tick) {
    return {
      hint: null,
      effect: asked.helped ? t(`colony.bar_information_effect_${slug}`) : text('bar_information_effect_none'),
    };
  }
  const known = relationState(state, slug).level >= config.game.bar.story_encounter.help.min_level;
  return { hint: known ? null : text('story_stranger_hint'), effect: null };
}

function lines(state: GameState, profile: Profile, texts: Texts, concern: string | null, story: string | null) {
  const runs = runsOf(profile);
  const today = state.tick + runs.ended;
  // An open request keeps its wording over the Sols; the next one from the same figure brings another.
  const helped = state.cantina.concerns.filter((c) => c.resolved && c.slug === concern).length + runs.ended;
  const all: Record<string, Line> = {};
  for (const [slug, c] of Object.entries(config.characters)) {
    if (c.game_role !== 'bar_trade') continue;
    all[`bar_trade_flavor_${slug}`] = pickLine(texts, `bar_trade_flavor_${slug}`, today, runs);
  }
  if (story) all[`story_encounter_${story}`] = pickLine(texts, `story_encounter_${story}`, today, runs);
  for (const part of concern ? ['intro', 'success', 'failure'] : []) {
    const base = `bar_concern_${String(concern)}_${part}`;
    all[base] = pickLine(texts, base, helped, runs);
  }
  return all;
}

function screen({ session, t, deps }: Ctx): Res {
  if (!session.run) return notFound;
  const { state } = session.run;
  const built = workingLevel(state, BAR) > 0;
  const cast = seat(state);
  const inCast = (key: string) => cast.includes(key);
  const live = state.cantina.offers.filter((o) => !o.accepted && o.expiresTick > state.tick);
  const offers = built ? live.filter((o) => inCast(o.fromMerchant ? 'merchant' : `offer_${String(o.rollKey)}`)) : [];
  const visitOf = (offer: Offer) =>
    offer.fromMerchant
      ? (state.merchant.visits.filter((v) => v.tickStart <= Math.trunc(offer.rollKey / 100)).at(-1)?.tickStart ?? null)
      : null;
  const offerTerms = offers.map((o): [number, ReturnType<typeof terms>] => [o.rollKey, terms(state, o)]);

  const lastEncounter = built ? state.cantina.encounters.filter(openEncounter(state.tick)).at(-1) : undefined;
  const encounter = lastEncounter && inCast(`encounter_${String(lastEncounter.createdTick)}`) ? lastEncounter : null;
  const lastConcern = built
    ? state.cantina.concerns.filter((c) => !c.resolved && c.expiresTick > state.tick).at(-1)
    : undefined;
  const concern = lastConcern && inCast(`concern_${String(lastConcern.createdTick)}`) ? lastConcern : null;
  const lastInfo = built
    ? state.cantina.informations.filter((c) => !c.resolved && c.expiresTick > state.tick).at(-1)
    : undefined;
  const info = lastInfo && inCast(`information_${String(lastInfo.createdTick)}`) ? lastInfo : null;
  const story = built ? storyFigure(state) : null;
  const visit = !built || inCast('merchant') ? activeVisit(state) : undefined;
  const options = knowledgeOptions(state, t);
  const veteranChoices: readonly string[] = config.game.bar.information_pool.veteran.knowledge_choices;
  const here = built ? presentCharacters(state) : [];
  const outcomeLines: Record<string, string> = {};
  if (info) {
    for (const outcome of ['drill_buffer', 'knowledge_boost', 'nav_discount', 'narrative_1', 'narrative_2']) {
      const key = `colony.bar_information_${info.slug}_${outcome}`;
      if (textAt(deps.texts, key) !== undefined) outcomeLines[outcome] = t(key);
    }
  }
  const { profile } = session;
  const stake = concern ? concernStake(state, concern) : 0;
  const successChance: Partial<Record<string, number>> = config.game.bar.concern.success_chance;
  const concernOdds = concern ? (successChance[concern.slug] ?? 1) : 1;
  const apCosts: Partial<Record<string, number>> = config.game.bar.concern.ap_cost;
  const consul = state.advisors.find((a) => a.personellId === config.advisors.trader.id);

  return {
    body: {
      relationships: built
        ? Object.entries(characters).flatMap(([slug, character]) => {
            const s = relationState(state, slug);
            const present = here.includes(slug);
            if (!s.met && !present) return [];
            return [
              {
                ...s,
                present,
                conversation: conversation(state, slug, t, deps.texts),
                key: slug,
                name: character?.name ?? t(`characters.role_${slug}`),
              },
            ];
          })
        : [],
      bartender: bartender(state, t),
      offers: offers.map((o) => ({
        id: o.rollKey,
        visit_id: visitOf(o),
        give_resource_id: o.giveResourceId,
        give_amount: o.giveAmount,
        get_resource_id: o.getResourceId,
        get_amount: o.getAmount,
        expires_tick: o.expiresTick,
        is_accepted: o.accepted,
        is_negotiated: Number(o.negotiated),
      })),
      offerTerms: map(offerTerms),
      offerDialogs: map(offerTerms.map(([id, x]) => [id, dialog(state, x, t)])),
      negotiatedOffers: map(offerTerms.filter(([, x]) => x.negotiated).map(([id]) => [id, true])),
      tradeAdvantage: built ? presentAdvantage(state, advantage(state, 'bar'), t) : null,
      merchantAdvantage: visit ? presentAdvantage(state, advantage(state, 'merchant'), t) : null,
      barLevel: levelOf(state, BAR),
      broken: standsBroken(state, BAR),
      currentSol: Math.min(config.game.run.tick_limit, Math.max(1, state.tick + 1)),
      merchantVisit: visit
        ? {
            id: visit.tickStart,
            tick_start: visit.tickStart,
            tick_end: visit.tickEnd,
            was_visited: Number(visit.visited),
          }
        : null,
      merchantItems: visit
        ? visit.items.map((item, i) => ({
            id: visit.tickStart * 10 + i,
            visit_id: visit.tickStart,
            item_type: item.type,
            label: t(`colony.merchant_item_${item.type}`, {
              sp: config.game.merchant.items.repair_kit.sp_amount,
              ap: config.game.merchant.items.ap_flex.ap_amount,
            }),
            cost_credits: item.cost,
            sold: Number(item.sold),
            price_credits: applyToPrice(item.cost, tradeAdvantage(state, 'merchant')),
          }))
        : [],
      merchantForecast: built ? forecast(state) : null,
      characterAssignment: assignment(state),
      offerSpots: map(
        state.cantina.offers
          .filter((o) => o.expiresTick > state.tick)
          .map((o, i) => [o.rollKey, OFFER_SPOTS[i % OFFER_SPOTS.length]]),
      ),
      firstVisit: profile.hintsEnabled && !profile.dismissed.includes('visit_cantina'),
      offerApCost: config.game.bar.ap_cost_accept,
      negotiateApCost: config.game.bar.ap_cost_negotiate,
      hasConsul: built && consul !== undefined && !isLocked(state, consul),
      encounter: encounter
        ? {
            id: encounter.createdTick,
            type: encounter.type,
            give_resource_id: encounter.giveResourceId,
            give_amount: encounter.giveAmount,
            credits_amount: encounter.creditsAmount,
            win_percent: encounter.winChance === null ? null : Math.round(encounter.winChance * 100),
            ap_cost: config.game.bar.encounter.ap_cost_accept,
            duration_ticks: encounter.durationTicks,
            expires_tick: encounter.expiresTick,
            is_accepted: encounter.accepted,
            resolved: encounter.resolved,
            ends_tick: encounter.endsTick,
          }
        : null,
      lines: lines(state, profile, deps.texts, concern?.slug ?? null, story),
      storyEncounterSlug: story !== null && inCast(`story_${story}`) ? story : null,
      storyTalk: storyTalk(state, t),
      concern: concern
        ? {
            id: concern.createdTick,
            character_slug: concern.slug,
            created_tick: concern.createdTick,
            expires_tick: concern.expiresTick,
            is_resolved: concern.resolved,
          }
        : null,
      informationEncounter: info
        ? {
            id: info.createdTick,
            character_slug: info.slug,
            outcome_key: info.outcome,
            created_tick: info.createdTick,
            expires_tick: info.expiresTick,
            is_resolved: info.resolved,
          }
        : null,
      knowledgeOptions: options,
      concernStake: stake > 0 ? { resource_id: 4, amount: stake } : null,
      concernChance: concernOdds < 1 ? Math.round(concernOdds * 100) : null,
      concernApCost: concern ? (apCosts[concern.slug] ?? 0) : null,
      devaKnowledgeChoices: options.filter((o) => veteranChoices.includes(o.key)),
      characters: config.characters,
      concernHasFailureLine:
        concern !== null && textAt(deps.texts, `colony.bar_concern_${concern.slug}_failure`) !== undefined,
      informationOutcomeLines: outcomeLines,
      conversationOptionCantinaLevel: config.path_depth.conversation_option_cantina_level,
      relationshipMaxLevel: config.path_depth.max_level,
    },
  };
}

export const cantinaViewRoutes: Routes = { 'GET /cantina': screen };
