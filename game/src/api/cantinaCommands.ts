// What the player does in the cantina: the answer to each command and the text of a refusal.
import { config } from '../data.ts';
import { act, type Action } from '../rules/actions.ts';
import { apAvailable } from '../rules/ap.ts';
import { concernSucceeds, getAmount } from '../rules/cantinaActions.ts';
import { knowledgeBlocker } from '../rules/knowledge.ts';
import { seat } from '../rules/presence.ts';
import type { GameState } from '../state.ts';
import type { Texts, Translate } from './i18n.ts';
import type { Ctx, Res, Routes } from './index.ts';
import { CREDITS, terms, bookedBonus, conversation, relationState, storyTalk, notFound, invalid } from './cantina.ts';
import type { Fields } from './cantina.ts';

// ---------------------------------------------------------------- actions

const stock = (state: GameState, resourceId: number): number =>
  ({
    1: state.resources.credits,
    3: state.resources.regolith,
    4: state.resources.compounds,
    5: state.resources.organics,
  })[resourceId] ?? 0;

function refusal(state: GameState, action: Action, code: string, t: Translate): Fields {
  if (code === 'building_broken') return { ok: false, error: code, message: t('colony.error_building_broken') };
  if (code === 'knowledge_not_selectable') {
    let target: number | null = null;
    if (action.type === 'talkToBartender') target = action.knowledgeId;
    else if (action.type === 'resolveConcern') target = action.knowledgeId ?? null;
    else if (action.type === 'resolveInformation') {
      const found = state.cantina.informations.find((i) => i.createdTick === action.encounter);
      target =
        found?.slug === 'ai_researcher'
          ? config.knowledge[config.game.bar.information_pool.ai_researcher.knowledge_target as 'cartography'].id
          : (action.knowledgeId ?? null);
    }
    const blocker = (target === null ? null : knowledgeBlocker(state, target)) ?? 'entity_not_found';
    return {
      ok: false,
      error: code,
      message: t('colony.knowledge_not_selectable', { reason: t(`knowledge.bonus_wait_${blocker}`) }),
      block_reason: blocker,
      ...(action.type === 'talkToBartender' ? { success: false } : {}),
    };
  }
  switch (action.type) {
    case 'talkToBartender':
      return {
        ok: false,
        success: false,
        error: code,
        ...(code === 'relationship_too_low' ? { message: t('colony.bartender_relationship_too_low') } : {}),
      };
    case 'buyItem':
      return {
        ok: false,
        error: code,
        message: t(
          code === 'insufficient_credits'
            ? 'colony.error_insufficient_credits'
            : `colony.merchant_error_${code.replace('merchant_', '')}`,
        ),
      };
    case 'converse': {
      if (code === 'conversation_option_locked') {
        const options = Object.entries(config.path_depth.conversation_options);
        const key = options.find(([, cost]) => cost === action.ap)?.[0] ?? '';
        const level =
          (config.path_depth.conversation_option_cantina_level as Partial<Record<string, number>>)[key] ?? 1;
        return {
          ok: false,
          error: code,
          message: t(`pathdepth.error_${code}`, { level }),
          requires_cantina_level: level,
        };
      }
      return {
        ok: false,
        error: code,
        message: t(
          `pathdepth.error_${code}`,
          code === 'conversation_ap_cap' ? { cap: config.path_depth.conversation_ap_cap_per_sol.base } : {},
        ),
      };
    }
    default:
      return {
        ok: false,
        error: code,
        message: t(code === 'not_present' ? 'colony.bar_not_present' : `colony.${code}`),
      };
  }
}

function command(
  build: (ctx: Ctx, body: Fields) => Action | Res,
  answer: (before: GameState, after: GameState, action: Action, t: Translate, texts: Texts) => Fields,
) {
  return (ctx: Ctx): Res => {
    const run = ctx.session.run;
    if (run?.state.run.status !== 'active') return notFound;
    const action = build(ctx, (ctx.body ?? {}) as Fields);
    if (!('type' in action)) return action;
    const before = run.state;
    const outcome = act(before, action);
    if (!outcome.ok) {
      seat(before);
      return { status: 422, keep: true, body: refusal(before, action, outcome.error, ctx.t) };
    }
    run.state = outcome.state;
    return { body: { ok: true, ...answer(before, run.state, action, ctx.t, ctx.deps.texts) } };
  };
}

const knowledgeId = (body: Fields): number | null => (typeof body.knowledge_id === 'number' ? body.knowledge_id : null);
const id = ({ params }: Ctx): number => Number(params.id);

function concernReward(before: GameState, after: GameState, action: Action, t: Translate): Fields {
  if (action.type !== 'resolveConcern') return {};
  const concern = before.cantina.concerns.find((c) => c.createdTick === action.concern);
  if (!concern) return {};
  const rules = config.game.bar.concern;
  const success = concernSucceeds(before, concern);
  const diff = (key: 'credits' | 'regolith' | 'compounds') => after.resources[key] - before.resources[key];
  const reward = ((): Fields => {
    switch (concern.slug) {
      case 'smuggler':
        return { reward: 'ship', ship_id: rules.smuggler.ship_id };
      case 'information_broker':
        return { reward: 'building_discount_voucher', discount_ap: rules.information_broker.discount_ap };
      case 'founder':
        return { reward: 'building_discount_voucher', discount_ap: success ? rules.founder.discount_ap : 0 };
      case 'mechanic':
        return {
          reward: 'ap_bonus',
          ap_bonus: rules.mechanic.ap_bonus,
          knowledge_id: action.knowledgeId,
          knowledge_result: bookedBonus(before, after, t),
        };
      case 'doctor':
        return { reward: 'compounds', amount: diff('compounds') };
      case 'prospector':
        return { reward: 'regolith', amount: diff('regolith') };
      case 'mercenary':
        return { reward: 'credits', amount: diff('credits') };
      case 'stranger':
        return { reward: 'credits', amount: diff('credits'), stake: -diff('compounds') };
      default:
        return { reward: 'trust' };
    }
  })();
  return {
    character_slug: concern.slug,
    success,
    ...reward,
    ap_available: apAvailable(after),
    credits_balance: after.resources.credits,
    regolith_balance: after.resources.regolith,
    compounds_balance: after.resources.compounds,
  };
}

function informationReward(before: GameState, after: GameState, action: Action, t: Translate): Fields {
  if (action.type !== 'resolveInformation') return {};
  const found = before.cantina.informations.find((i) => i.createdTick === action.encounter);
  if (!found) return {};
  const base = { character_slug: found.slug, outcome_key: found.outcome };
  if (found.outcome === 'drill_buffer' || found.outcome === 'nav_discount') {
    return { ...base, reward: found.outcome, effect: t(`colony.bar_information_effect_${found.outcome}`) };
  }
  if (found.outcome !== 'knowledge_boost') {
    const { name } = config.characters[found.slug];
    return { ...base, reward: 'narrative', effect: t('colony.bar_information_effect_none', { name }) };
  }
  const result = bookedBonus(before, after, t);
  if (!result) return {};
  const rules = config.game.bar.information_pool[found.slug];
  return {
    ...base,
    reward: 'knowledge_boost',
    ap_bonus: rules.knowledge_boost_ap,
    knowledge_id: result.knowledge_id,
    knowledge_result: result,
  };
}

const storyReward = (_before: GameState, after: GameState, _action: Action, t: Translate): Fields => ({
  effect: storyTalk(after, t)?.effect,
});

export const cantinaCommandRoutes: Routes = {
  'POST /colony/bar/story': command(() => ({ type: 'askStory' }), storyReward),
  'POST /colony/bar/accept/:id': command(
    (ctx, body) => ({
      type: 'acceptOffer',
      offer: id(ctx),
      characterSlug: typeof body.character_slug === 'string' ? body.character_slug : null,
    }),
    (before, after, action) => {
      const offer = before.cantina.offers.find((o) => action.type === 'acceptOffer' && o.rollKey === action.offer);
      if (!offer) return {};
      return {
        give_resource_id: offer.giveResourceId,
        give_amount: offer.giveAmount,
        get_resource_id: offer.getResourceId,
        get_amount: getAmount(before, offer),
        ap_available: apAvailable(after),
        give_resource_amount: stock(after, offer.giveResourceId),
        get_resource_amount: stock(after, offer.getResourceId),
      };
    },
  ),
  'POST /colony/bar/negotiate/:id': command(
    (ctx) => ({ type: 'negotiate', offer: id(ctx) }),
    (_before, after, action) => {
      if (action.type !== 'negotiate') return {};
      const offer = after.cantina.offers.find((o) => o.rollKey === action.offer);
      if (!offer) return {};
      if (!offer.negotiated) {
        return {
          success: false,
          give_resource_id: offer.giveResourceId,
          give_amount: offer.giveAmount,
          ap_spent: config.game.bar.ap_cost_negotiate,
          ap_available: apAvailable(after),
        };
      }
      const x = terms(after, offer);
      return {
        success: true,
        give_resource_id: x.give_resource_id,
        give_amount: x.give_amount,
        get_resource_id: x.get_resource_id,
        get_amount: x.get_amount,
        terms: x,
        ap_available: apAvailable(after),
        give_resource_amount: stock(after, x.give_resource_id),
        get_resource_amount: stock(after, x.get_resource_id),
      };
    },
  ),
  'POST /colony/bar/accept-encounter/:id': command(
    (ctx) => ({ type: 'acceptEncounter', encounter: id(ctx) }),
    (before, after, action) => {
      const e = after.cantina.encounters.find(
        (x) => action.type === 'acceptEncounter' && x.createdTick === action.encounter,
      );
      if (!e) return {};
      const balance = { ap_available: apAvailable(after), credits_balance: after.resources.credits };
      if (e.type === 'contract') return { type: e.type, ends_tick: e.endsTick, ...balance };
      const paid = e.giveResourceId === CREDITS ? (e.giveAmount ?? 0) : 0;
      const won = e.type === 'auction' || after.resources.credits - before.resources.credits + paid > 0;
      return {
        type: e.type,
        ...(e.type === 'wager' ? { won } : {}),
        credits_amount: won ? e.creditsAmount : 0,
        give_resource_id: e.giveResourceId,
        ...balance,
        ...(e.giveResourceId ? { give_resource_amount: stock(after, e.giveResourceId) } : {}),
      };
    },
  ),
  'POST /colony/bar/talk-to-bartender': command(
    (_ctx, body) => {
      const target = knowledgeId(body);
      return target === null ? invalid : { type: 'talkToBartender', knowledgeId: target };
    },
    (before, after, _action, t) => ({
      success: true,
      ap_added: config.game.bartender.ap_bonus,
      interaction_count: after.cantina.bartender.adviceCount,
      knowledge_result: bookedBonus(before, after, t),
    }),
  ),
  'POST /colony/bar/concern/:id': command(
    (ctx, body) => ({ type: 'resolveConcern', concern: id(ctx), knowledgeId: knowledgeId(body) }),
    concernReward,
  ),
  'POST /colony/bar/information-encounter/:id': command(
    (ctx, body) => ({ type: 'resolveInformation', encounter: id(ctx), knowledgeId: knowledgeId(body) }),
    informationReward,
  ),
  'POST /colony/merchant/buy/:id': command(
    (ctx) => {
      const state = ctx.session.run?.state;
      const visit = Math.trunc(id(ctx) / 10);
      const item = state?.merchant.visits.find((v) => v.tickStart === visit)?.items[id(ctx) % 10];
      return { type: 'buyItem', visit, item: item?.type ?? '' };
    },
    (_before, after, action, t) => ({
      message:
        action.type === 'buyItem' && action.item === 'ap_flex'
          ? t('colony.merchant_ap_flex_done', { ap: config.game.merchant.items.ap_flex.ap_amount })
          : t('colony.merchant_purchase_done'),
      credits: after.resources.credits,
    }),
  ),
  'POST /colony/merchant/visit/:id/open': (ctx) => {
    const run = ctx.session.run;
    if (run?.state.run.status !== 'active') return notFound;
    // The rule marks the newest visit, which is the only one a screen can open.
    if (run.state.merchant.visits.at(-1)?.tickStart === id(ctx)) {
      const outcome = act(run.state, { type: 'openMerchant' });
      if (outcome.ok) run.state = outcome.state;
    }
    return { body: { ok: true } };
  },
  'POST /colony/path-depth/character/:key/invest': command(
    ({ params }, body) => ({ type: 'converse', character: params.key ?? '', ap: Number(body.ap ?? 1) }),
    (before, after, action, t, texts) => {
      if (action.type !== 'converse') return {};
      const was = relationState(before, action.character);
      const s = relationState(after, action.character);
      return {
        level: s.level,
        ap_spend: s.ap_spend,
        ap_for_levelup: s.ap_for_levelup,
        leveled_up: s.level > was.level,
        wasted: Math.max(0, action.ap - (was.ap_for_levelup - was.ap_spend)),
        level_cap: s.level_cap,
        ap_cap: null,
        apAvailable: apAvailable(after),
        conversation: conversation(after, action.character, t, texts),
      };
    },
  ),
};
