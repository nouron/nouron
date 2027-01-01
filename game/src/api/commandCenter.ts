// The command center screen (CommandCenterController) with the stipend and the Nexus actions.
import { buildingById, config } from '../data.ts';
import type { EventName } from '../events.ts';
import { act, type Action } from '../rules/actions.ts';
import { levelOf, standsBroken, workingLevel } from '../rules/economy.ts';
import { COMMAND_CENTER, SCIENCELAB, SECURITY_HUB, TRADING_POST, UPLINK_STATION } from '../rules/ids.ts';
import { channelOpen, channelReadyTick, channelTrust, relayIncome } from '../rules/homeChannel.ts';
import { curveYield, knowledgeLevel } from '../rules/knowledge.ts';
import { phaseProgress } from '../rules/solReport.ts';
import { applyToPrice, tradeAdvantage } from '../rules/trade.ts';
import { hungerTrust, nextTrust, organicsBalance } from '../rules/tick.ts';
import type { GameState } from '../state.ts';
import { stormOutlook } from './actions.ts';
import { apPerRank, rankName } from './advisors.ts';
import type { Translate } from './i18n.ts';
import type { Ctx, Res, Routes } from './index.ts';
import { bandOf, colonistsOverview } from './shell.ts';

const MINUS = '−';
const ROMAN: Partial<Record<string, string>> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' };
const roman = (n: number): string => ROMAN[String(n)] ?? String(n);

function nexusImport(state: GameState, t: Translate) {
  const post = config.buildings.tradingPost;
  const postLevel = workingLevel(state, TRADING_POST);
  const curve: Record<string, number> = config.knowledge.trade.trade_price_bonus_per_lv;
  const level = knowledgeLevel(state, 'trade');
  const points = [
    // The trading post lowers Nexus prices from its third tier on.
    { key: 'trading_post', bp: postLevel >= 3 ? Math.round(post.merchant_price_bonus * 10000) : 0 },
    { key: 'trade_knowledge', bp: curveYield(curve, level) * 100 },
  ];
  const total = tradeAdvantage(state, 'nexus');
  const totalPercent = Math.trunc(total / 100);
  const sources = points.map(({ key, bp }) => ({
    key,
    label_key: `colony.trade_source_${key}`,
    value: bp / 10000,
    percent: Math.trunc(bp / 100),
  }));
  const lines = sources
    .filter((s) => s.percent > 0)
    .map((s) => ({
      key: s.key,
      label:
        s.key === 'trading_post'
          ? t('colony.trade_line_trading_post', { tier: roman(postLevel) })
          : t('colony.trade_line_trade_knowledge', { level }),
      short: `${s.key === 'trading_post' ? t('colony.trade_short_trading_post') : t('colony.trade_short_trade_knowledge', { level })} ${MINUS}${String(s.percent)}`,
      percent: s.percent,
      percent_text: `${MINUS}${String(s.percent)} %`,
    }));
  const totalText = `${MINUS}${String(totalPercent)} %`;
  const sourcesText = lines.map((l) => l.short).join(', ');
  const base: [number, number][] = [
    [3, config.game.economy.delayed_import_price['3']],
    [4, config.game.economy.compound_import_price],
    [5, config.game.economy.delayed_import_price['5']],
  ];
  return {
    resources: Object.fromEntries(base.map(([id, price]) => [id, { base: price, price: applyToPrice(price, total) }])),
    advantage: {
      channel: 'nexus',
      sources,
      total: total / 10000,
      total_percent: totalPercent,
      capped:
        points.reduce((sum, p) => sum + p.bp, 0) > Math.round(config.game.bar.trade_terms.silent_cap.nexus * 10000),
    },
    advantage_view: {
      channel: 'nexus',
      total_percent: totalPercent,
      total_text: totalText,
      sign: MINUS,
      lines,
      sources_text: sourcesText,
      summary:
        totalPercent > 0 ? t('colony.trade_price_advantage_line', { total: totalText, sources: sourcesText }) : null,
      hints:
        postLevel >= 3
          ? []
          : [
              t('colony.trade_hint_trading_post_tier', {
                tier: roman(3),
                percent: Math.round(post.merchant_price_bonus * 100),
              }),
            ],
    },
  };
}

export function openTask(state: GameState, taskKey: string, event: EventName, interval: number) {
  const objective = state.run.objectives.find((o) => o.taskKey === taskKey && o.completedAt === null);
  const past = state.events.filter((e) => e.event === event);
  if (!objective || past.length >= objective.target) return null;
  const last = past.at(-1);
  const nextTick = last ? Math.max(state.tick, last.tick + interval) : state.tick;
  return { done: past.length, target: objective.target, interval, next_tick: nextTick, ready: nextTick <= state.tick };
}

/** What the next Sol change brings in Credits. */
export function creditsNet(state: GameState): number {
  const running = levelOf(state, COMMAND_CENTER) > 0;
  const income = running ? config.game.credits.nexus_subsidy + relayIncome({ ...state, tick: state.tick + 1 }) : 0;
  const perRank: Partial<Record<string, number>> = config.game.advisor.upkeep;
  return income - state.advisors.reduce((sum, a) => sum + (perRank[String(a.rank)] ?? 10), 0);
}

function delivery(state: GameState, sol: number) {
  const task = config.game.run.tasks.task_nexus_delivery;
  const open = openTask(state, 'task_nexus_delivery', 'colony.nexus_delivery', task.interval);
  if (!open) return null;
  const { resources } = state;
  const food = organicsBalance(state);
  return {
    ...open,
    goods: [
      { resource_id: 3, need: task.packet_regolith, have: resources.regolith },
      { resource_id: 5, need: task.packet_organics, have: resources.organics },
      { resource_id: 4, need: task.packet_compounds, have: resources.compounds },
    ],
    hunger_risk: food.harvest + resources.organics - task.packet_organics < food.need,
    next_sol: sol + open.next_tick - state.tick,
  };
}

function repayment(state: GameState, sol: number) {
  const { rate, interval } = config.game.run.tasks.task_nexus_repayment;
  const open = openTask(state, 'task_nexus_repayment', 'colony.nexus_repayment', interval);
  if (!open) return null;
  const planned = (paid: number) => Math.max(0, config.game.run.start_loan - paid * rate);
  const debt = state.run.nexusDebt;
  // The first instalments repay the start loan, the rest is the Nexus' share of the profits.
  const loan = Math.min(open.target, Math.ceil(config.game.run.start_loan / rate));
  const arrears = Math.max(0, debt - planned(open.done));
  return {
    ...open,
    rate,
    due: rate + arrears,
    arrears,
    loan: { done: Math.min(open.done, loan), target: loan },
    share: { done: Math.max(0, open.done - loan), target: open.target - loan },
    debt,
    debt_after: Math.min(debt, planned(open.done + 1)),
    credits: state.resources.credits,
    upkeep_risk: state.resources.credits - rate - arrears + creditsNet(state) < 0,
    next_sol: sol + open.next_tick - state.tick,
  };
}

function foodOutlook(state: GameState) {
  const { harvest, need } = organicsBalance(state);
  const stock = state.resources.organics;
  if (need < 1 || harvest >= need) return { status: 'ok', sols_left: null, unfed: 0, need, penalty: 0 };
  const unfed = Math.max(0, need - stock - harvest);
  if (unfed === 0)
    return { status: 'draining', sols_left: Math.trunc(stock / (need - harvest)), unfed: 0, need, penalty: 0 };
  return {
    status: 'short',
    sols_left: 0,
    unfed,
    need,
    penalty: -hungerTrust({ hunger: { streak: state.hunger.streak + 1, unfed, need } }),
  };
}

/** Trust events that still act on the coming Sol, with what they will do on the Sols after. */
function trustLines(state: GameState) {
  const tick = state.tick + 1;
  const values: Partial<Record<string, number>> = config.game.trust.events;
  const profiles: Record<string, number[]> = config.game.trust.event_profiles;
  const assigned: Partial<Record<string, string>> = config.game.trust.event_profile;
  const mitigation = workingLevel(state, SECURITY_HUB) > 0 ? config.buildings.securityHub.trust_event_mitigation : 0;
  const unique = new Map(state.trustEvents.map((e) => [`${e.type}|${String(e.tick)}`, e]));
  return [...unique.values()].flatMap((e) => {
    let delta = values[e.type] ?? 0;
    if (delta < 0) delta = Math.min(0, delta + mitigation);
    const profile = profiles[assigned[e.type] ?? 'instant'] ?? [100];
    const age = tick - e.tick;
    if (age < 0 || profile[age] === undefined) return [];
    // PHP rounds halves away from zero.
    const at = (percent: number) => Math.sign(delta) * Math.round(Math.abs((delta * percent) / 100)) + 0;
    const value = at(profile[age]);
    const following = profile.slice(age + 1).map(at);
    if (value === 0 && following.reduce((a, b) => a + b, 0) === 0) return [];
    return [{ tick: e.tick, type: e.type, value, following }];
  });
}

/** The card of the home channel: what it brings and costs, how long it still runs, when it can start again. */
function homeChannel(state: GameState, sol: number) {
  const { trust_per_uplink_level: per, sols, fade_sols: fade, pause_sols: pause } = config.game.trust.home_channel;
  const level = workingLevel(state, UPLINK_STATION);
  const relay = level * config.game.credits.relay_bonus_per_uplink_level;
  const ready = channelReadyTick(state);
  const next = { ...state, tick: state.tick + 1 };
  const opened = act(state, { type: 'openHomeChannel' });
  const status = channelOpen(next) ? 'open' : ready > state.tick ? 'pause' : 'ready';
  const without = -creditsNet(state) + relay;
  return {
    status,
    // On the last Sol of the time the line already belongs to Nexus again with the next Sol change.
    sols_left: status === 'open' ? ready - pause - state.tick : 0,
    next_sol: sol + ready - state.tick,
    trust: level * per,
    fading: status === 'pause' ? channelTrust(next) : 0,
    relay,
    total: relay * sols,
    sols,
    fade,
    pause,
    mood_now: bandOf(nextTrust(state)).key,
    mood_then: opened.ok ? bandOf(nextTrust(opened.state)).key : null,
    debt_risk: opened.ok && without * sols > state.resources.credits,
  };
}

const notFound: Res = { status: 404, body: { message: 'Not Found' } };

function data({ session, t }: Ctx): Res {
  const run = session.run;
  if (!run) return notFound;
  const { state } = run;
  const limit = config.game.run.tick_limit;
  const sol = Math.min(limit, Math.max(1, state.tick + 1));
  const numbers = workingLevel(state, SCIENCELAB) >= 1;
  const debtMax = config.game.run.nexus_debt_fail_threshold;
  const debtPct = debtMax > 0 ? (state.run.nexusDebt / debtMax) * 100 : 0;
  const lines = trustLines(state)
    .map((l) => ({ tick: l.tick, description: t(`trust.event_${l.type}`), delta: l.value, following: l.following }))
    .filter((l) => l.delta !== 0 || l.following.length > 0)
    .sort((a, b) => b.tick - a.tick);
  const deltas = run.lastSolDeltas as Record<string, number> | null;
  const food = foodOutlook(state);
  const types = Object.entries(config.advisors);

  return {
    body: {
      colonists: colonistsOverview(state),
      phaseProgress: phaseProgress(state, t),
      stipendTiers: Object.entries(config.game.stipend.tiers).map(([key, tier]) => ({
        key,
        cost: tier.cost,
        trust: (config.game.trust.events as Partial<Record<string, number>>)[tier.event_key] ?? 0,
      })),
      homeChannel: homeChannel(state, sol),
      solLimit: limit,
      currentSol: sol,
      nexusDebt: state.run.nexusDebt,
      nexusDebtMax: debtMax,
      nexusDebtTone: debtPct >= 95 ? 'danger' : debtPct >= 80 ? 'warning' : 'neutral',
      totalBuildings: state.buildings.filter((b) => b.level >= 1).length,
      damagedBuildings: state.buildings
        .filter((b) => b.level >= 1 && b.statusPoints <= config.game.onboarding.hint_repair_urgent_sp)
        .sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId)
        .map((b) => {
          const definition = buildingById(b.buildingId);
          return {
            building_id: b.buildingId,
            instance_id: b.instanceId,
            building_key: definition.name,
            label: t(`techtree.${definition.name}`),
            status_points: Math.trunc(b.statusPoints),
            max_status_points: definition.maxStatusPoints,
            tile_x: b.tileX,
            tile_y: b.tileY,
          };
        }),
      lastSolDeltas: deltas && !numbers ? { ...deltas, trust: undefined } : deltas,
      advisors: state.advisors.map((a) => {
        const key = types.find(([, c]) => c.id === a.personellId)?.[0] ?? null;
        return {
          type_key: key,
          name: key ? t(`advisors.${key}`) : '?',
          rank: a.rank,
          rank_name: rankName(a.rank),
          ap_per_tick: apPerRank(a.rank),
        };
      }),
      trustEvents: numbers ? lines : lines.map(({ tick, description }) => ({ tick, description })),
      ...(numbers
        ? { trustEventsSum: lines.reduce((sum, l) => sum + l.delta, 0), trustEventCap: config.game.trust.event_cap }
        : {}),
      uplinkLevel: workingLevel(state, UPLINK_STATION),
      uplinkBroken: standsBroken(state, UPLINK_STATION),
      nexusImport: nexusImport(state, t),
      nexusDelivery: state.run.status === 'active' ? delivery(state, sol) : null,
      nexusRepayment: state.run.status === 'active' ? repayment(state, sol) : null,
      foodOutlook: numbers ? food : { ...food, penalty: null },
      stormFront: stormOutlook(state, t),
      trustNumbersVisible: numbers,
    },
  };
}

type Fields = Record<string, unknown>;

function command(
  build: (body: Fields) => Action,
  message: (error: string) => string,
  answer: (before: GameState, after: GameState, body: Fields) => Fields,
) {
  return ({ session, t, body }: Ctx): Res => {
    const run = session.run;
    if (run?.state.run.status !== 'active') return notFound;
    const fields = (body ?? {}) as Fields;
    const before = run.state;
    const outcome = act(before, build(fields));
    if (!outcome.ok) {
      return { status: 422, body: { ok: false, error: outcome.error, message: t(message(outcome.error)) } };
    }
    run.state = outcome.state;
    return { body: { ok: true, ...answer(before, run.state, fields) } };
  };
}

const paid = (before: GameState, after: GameState) => before.resources.credits - after.resources.credits;
const IMPORT_ERRORS: Partial<Record<string, string>> = {
  building_broken: 'colony.nexus_uplink_broken',
  credit_limit: 'colony.nexus_import_no_credits',
  uplink_required: 'colony.nexus_import_uplink_required',
};
const importError = (error: string) => IMPORT_ERRORS[error] ?? 'colony.nexus_import_invalid';
const taskError = (error: string) =>
  error === 'uplink_required' || error === 'building_broken' ? importError(error) : `colony.nexus_${error}`;
const target = (state: GameState, taskKey: string) =>
  state.run.objectives.find((o) => o.taskKey === taskKey)?.target ?? 0;
const times = (state: GameState, event: EventName) => state.events.filter((e) => e.event === event).length;

export const commandCenterRoutes: Routes = {
  'GET /command-center': data,
  'POST /colony/stipend': command(
    (body) => ({ type: 'stipend', tier: typeof body.tier === 'string' ? body.tier : '' }),
    (error) => `colony.${error}`,
    (before, after, body) => ({ tier: body.tier, cost: paid(before, after), credits: after.resources.credits }),
  ),
  'POST /colony/home-channel': command(
    () => ({ type: 'openHomeChannel' }),
    (error) => (error === 'home_channel_busy' ? 'colony.home_channel_busy' : importError(error)),
    () => ({}),
  ),
  'POST /colony/nexus/import-compounds': command(
    (body) => ({ type: 'importCompounds', amount: Number(body.amount) }),
    importError,
    (before, after, body) => ({
      amount: Number(body.amount),
      cost: paid(before, after),
      unit_price: paid(before, after) / Number(body.amount),
      credits: after.resources.credits,
      compounds: after.resources.compounds,
    }),
  ),
  'POST /colony/nexus/import-delayed': command(
    (body) => ({ type: 'importDelayed', resourceId: Number(body.resource_id), amount: Number(body.amount) }),
    importError,
    (before, after, body) => {
      const deliverAt = after.nexusImports.at(-1)?.deliverAtTick ?? after.tick;
      return {
        resource_id: Number(body.resource_id),
        amount: Number(body.amount),
        cost: paid(before, after),
        unit_price: paid(before, after) / Number(body.amount),
        credits: after.resources.credits,
        deliver_at_tick: deliverAt,
        delivery_ticks: deliverAt - after.tick,
      };
    },
  ),
  'POST /colony/nexus/deliver': command(
    () => ({ type: 'deliver' }),
    taskError,
    (_before, after) => ({
      delivery: { done: times(after, 'colony.nexus_delivery'), target: target(after, 'task_nexus_delivery') },
    }),
  ),
  'POST /colony/nexus/repay': command(
    () => ({ type: 'repay' }),
    taskError,
    (before, after) => ({
      repayment: {
        done: times(after, 'colony.nexus_repayment'),
        target: target(after, 'task_nexus_repayment'),
        paid: paid(before, after),
      },
    }),
  ),
};
