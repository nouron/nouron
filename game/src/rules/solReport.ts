// What the player sees after ending a Sol. Texts come from the caller's
// translate function, so this file knows language keys only.
import { buildingById, config } from '../data.ts';
import type { EventName, EventParams } from '../events.ts';
import type { GameState } from '../state.ts';
import { freeSupply, workingLevel } from './economy.ts';
import { channelOpen, channelTrust } from './homeChannel.ts';
import { nexusTrust, openRequest, relayFactor } from './nexusEffects.ts';
import { SCIENCELAB, UPLINK_STATION } from './ids.ts';
import { isRevealed } from './objectives.ts';
import { phase1Criteria } from './run.ts';
import { eventTrust, foodNeed, homesickTrust, hungerTrust, organicsBalance, staffingShare } from './tick.ts';

export type Translate = (key: string, params?: Record<string, string | number>) => string;

type Tone = 'neutral' | 'good' | 'warning' | 'danger';
interface Line {
  label: string;
  detail: string;
  tone: Tone;
  beat?: boolean;
  from?: number;
  to?: number;
  key?: string;
  reason?: string;
  band_from?: string;
  band_to?: string;
}
interface Group {
  key: string;
  title: string;
  icon: string;
  lines: Line[];
}

type Params = Record<string, unknown>;
type Events = <K extends EventName>(event: K) => EventParams[K][];

const signed = (n: number): string => (n > 0 ? '+' : '') + String(n);
const thousands = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const num = (value: unknown): number => (typeof value === 'number' ? value : 0);
const plain = (label: string, tone: Tone): Line => ({ label, detail: '', tone });

function decay(before: GameState, after: GameState, events: Events, t: Translate): Group | null {
  const lines: Line[] = events('techtree.level_down').map((p) => ({
    label: t(`techtree.${text(p.entity_name)}`),
    detail: t('colony.sol_report_level_to', { level: num(p.new_level) }),
    tone: 'danger',
    beat: true,
  }));
  for (const p of events('colony.building_broken')) {
    lines.push({
      label: t(`techtree.${buildingById(num(p.building_id)).name}`),
      detail: t('colony.sol_report_broken'),
      tone: 'danger',
      beat: true,
    });
  }
  if (lines.length === 0) {
    const worn = after.buildings.some((b) => {
      const was = before.buildings.find((o) => o.buildingId === b.buildingId && o.instanceId === b.instanceId);
      return was !== undefined && b.statusPoints < was.statusPoints;
    });
    if (!worn) return null;
    lines.push({
      label: t('colony.sol_report_wear_label'),
      detail: t('colony.sol_report_wear_detail'),
      tone: 'neutral',
      beat: false,
    });
  }
  return { key: 'decay', title: t('colony.sol_report_group_decay'), icon: 'arrow-down-circle', lines };
}

function happenings(before: GameState, after: GameState, events: Events, t: Translate): Group | null {
  const lines: Line[] = [];
  const mission = (p: { mission_key: string }) => t(`missions.${text(p.mission_key)}_name`);

  if (events('merchant.visit').length > 0) lines.push(plain(t('colony.sol_report_event_merchant'), 'good'));
  for (const p of events('hangar.mission_completed')) {
    lines.push({ label: t('missions.sol_report_completed'), detail: mission(p), tone: 'good' });
  }
  for (const p of events('hangar.mission_aborted')) {
    lines.push({ label: t('missions.sol_report_aborted'), detail: mission(p), tone: 'warning', beat: true });
  }
  for (const p of events('hangar.mission_failed')) {
    const detail = p.find_missing === true ? t('missions.sol_report_find_missing') : mission(p);
    lines.push({ label: t('missions.sol_report_failed'), detail, tone: 'warning', beat: true });
  }
  for (const p of events('colony.stipend_purchased')) {
    const values: Partial<Record<string, number>> = config.game.trust.events;
    const trust = values[`stipend_${text(p.tier)}`] ?? 0;
    lines.push({
      label: t('colony.sol_report_stipend'),
      detail: t('colony.sol_report_stipend_detail', { cost: num(p.cost), trust }),
      tone: 'good',
    });
  }
  if (channelOpen(before) && !channelOpen(after)) lines.push(plain(t('colony.sol_report_channel_end'), 'neutral'));
  for (const p of events('techtree.advisor_hired')) {
    lines.push({
      label: t('colony.sol_report_advisor_hired'),
      detail: t('colony.sol_report_advisor_hired_detail', {
        name: t(`advisors.${text(p.advisor_type)}`),
        cost: num(p.credits_cost),
      }),
      tone: 'neutral',
    });
  }
  for (const p of events('encounter.storm_resolved')) {
    const { abgewehrt, beschaedigt, kritisch } = p.counts;
    lines.push({
      label: t('colony.sol_report_event_storm'),
      detail: t('colony.sol_report_storm_detail', { abgewehrt, beschaedigt, kritisch }),
      tone: kritisch > 0 ? 'danger' : beschaedigt > 0 ? 'warning' : 'good',
      beat: kritisch > 0,
    });
  }
  for (const p of events('encounter.instability_triggered')) {
    lines.push({
      label: t('colony.sol_report_event_instability'),
      detail: t('colony.sol_report_instability_detail', { sols: num(p.outage_sols) }),
      tone: 'warning',
      beat: false,
    });
  }
  for (const p of events('encounter.plague_triggered')) {
    const detail =
      p.reason === 'chance'
        ? t('colony.sol_report_plague_detail_chance')
        : p.reason === 'trust'
          ? t('colony.sol_report_plague_detail_trust', { trust: t(`trust.band_${text(p.trust_band)}`) })
          : t('colony.sol_report_plague_detail_hunger', { streak: num(p.hunger_streak) });
    lines.push({ label: t('colony.sol_report_event_plague'), detail, tone: 'danger', beat: true });
  }

  if (lines.length === 0) return null;
  return { key: 'events', title: t('colony.sol_report_group_events'), icon: 'broadcast', lines };
}

function production(before: GameState, after: GameState, t: Translate): Group {
  const lines: Line[] = [];
  const shown = [
    ['regolith', 'res_regolith'],
    ['compounds', 'res_werkstoffe'],
    ['organics', 'res_organika'],
  ] as const;
  for (const [resource, key] of shown) {
    const from = before.resources[resource];
    const to = after.resources[resource];
    if (to > from)
      lines.push({ label: t(`resources.${key}`), detail: `+${String(to - from)}`, tone: 'good', from, to });
  }
  if (lines.length === 0) lines.push(plain(t('colony.sol_report_no_production'), 'warning'));

  const cap = after.resources.supply;
  const colonists = Math.max(0, cap);
  const jobs = Math.max(0, cap - freeSupply(after));
  lines.push({
    label: t('resources.res_supply'),
    detail: t('colony.sol_report_supply_used', { used: Math.min(colonists, jobs), cap }),
    tone: cap < before.resources.supply ? 'warning' : 'neutral',
  });

  const need = foodNeed(after);
  if (need >= 1) {
    const hungry = after.hunger.streak > 0;
    const { harvest } = organicsBalance(after);
    lines.push({
      label: t('colony.sol_report_food'),
      detail: hungry
        ? t('colony.sol_report_food_shortage', { unfed: after.hunger.unfed, need: after.hunger.need })
        : need > harvest
          ? t('colony.sol_report_food_gap', { amount: need, harvest })
          : t('colony.sol_report_food_ok', { amount: need }),
      tone: hungry || need > harvest ? 'warning' : 'neutral',
    });
  }

  const unfilled = Math.max(0, jobs - colonists);
  if (unfilled > 0) {
    lines.push({
      label: t('colony.sol_report_staffing'),
      detail: t('colony.sol_report_understaffed', { count: unfilled, pct: Math.round(staffingShare(after) * 100) }),
      tone: 'warning',
    });
  }
  return { key: 'production', title: t('colony.sol_report_group_production'), icon: 'box-seam', lines };
}

const band = (trust: number) => {
  const { bands } = config.game.trust;
  return bands.reduce((match, b) => (trust >= b.min ? b : match), bands[0] ?? { key: '', min: 0 });
};

function colony(before: GameState, after: GameState, events: Events, t: Translate): Group {
  const from = before.resources.trust;
  const to = after.resources.trust;
  const withNumbers = workingLevel(after, SCIENCELAB) >= 1;
  const shift = withNumbers ? to - from : band(to).min - band(from).min;
  const reasons = [
    [eventTrust(after), 'popup_trust_events'],
    [hungerTrust(after), 'popup_trust_hunger'],
    // Only what this Sol added: the rest was already part of the trust before.
    [homesickTrust(after) - homesickTrust(before), 'popup_trust_homesick'],
    [channelTrust(after) - channelTrust(before), 'popup_trust_channel'],
    [nexusTrust(after) - nexusTrust(before), 'popup_trust_nexus'],
  ] as const;
  const lines: Line[] = [
    {
      key: 'trust',
      label: t('resources.res_trust'),
      detail: withNumbers ? signed(to - from) : t(`trust.band_${band(to).key}`),
      reason: reasons
        .filter(([value]) => value !== 0)
        .map(([value, key]) => t(`resources.${key}`) + (withNumbers ? ` ${signed(value)}` : ''))
        .join(', '),
      tone: shift > 0 ? 'good' : shift < 0 ? 'danger' : 'neutral',
      band_from: band(from).key,
      band_to: band(to).key,
      ...(withNumbers ? { from, to } : {}),
    },
  ];

  const credits = after.resources.credits - before.resources.credits;
  lines.push({
    label: t('resources.res_credits'),
    detail: `${signed(credits)} Cr`,
    tone: credits > 0 ? 'good' : credits < 0 ? 'danger' : 'neutral',
    from: before.resources.credits,
    to: after.resources.credits,
  });
  const debt = after.run.nexusDebt - before.run.nexusDebt;
  if (debt > 0) lines.push({ label: t('colony.sol_report_new_debt'), detail: `+${String(debt)} Cr`, tone: 'danger' });
  for (const p of events('colony.passive_credits')) {
    for (const [field, key] of [
      ['subsidy', 'sol_report_subsidy'],
      ['relay_bonus', 'sol_report_relay'],
    ] as const) {
      if (num(p[field]) > 0)
        lines.push({ label: t(`colony.${key}`), detail: `+${String(num(p[field]))} Cr`, tone: 'good' });
    }
  }
  if (workingLevel(after, UPLINK_STATION) > 0 && (channelOpen(after) || relayFactor(after) === 0)) {
    const reason = channelOpen(after) ? 'sol_report_relay_channel' : 'sol_report_relay_cut';
    lines.push({ ...plain(t('colony.sol_report_relay'), 'neutral'), detail: t(`colony.${reason}`) });
  }
  const perRank: Partial<Record<string, number>> = config.game.advisor.upkeep;
  const upkeep = after.advisors.reduce((sum, a) => sum + (perRank[String(a.rank)] ?? 10), 0);
  if (upkeep > 0) lines.push({ label: t('colony.sol_report_upkeep'), detail: `−${String(upkeep)} Cr`, tone: 'danger' });

  for (const advisor of after.advisors) {
    const was = before.advisors.find((a) => a.personellId === advisor.personellId);
    if (was && advisor.rank > was.rank) {
      lines.push({
        label: t('colony.sol_report_advisor'),
        detail: t('colony.sol_report_advisor_promoted', { rank: advisor.rank }),
        tone: 'good',
        beat: true,
      });
    }
  }
  return { key: 'colony', title: t('colony.sol_report_group_colony'), icon: 'people', lines };
}

function runLines(before: GameState, after: GameState, sol: number, t: Translate): Group {
  const lines: Line[] = [];
  const { phase, objectives } = after.run;
  if (phase > before.run.phase) {
    lines.push({ ...plain(t('colony.sol_report_phase_reached', { phase }), 'good'), beat: true });
  }
  if (phase >= 2 && objectives.length > 0) {
    const done = objectives.filter((o) => o.completedAt !== null).length;
    lines.push(
      plain(t('colony.sol_report_objectives', { done, total: objectives.length }), done > 0 ? 'good' : 'neutral'),
    );
  }
  if (openRequest(after)?.solsLeft === config.game.nexus_requests.answer_sols) {
    lines.push({ ...plain(t('colony.sol_report_request'), 'warning'), beat: true });
  }
  lines.push(plain(t('colony.sol_report_sol_counter', { sol, limit: config.game.run.tick_limit }), 'neutral'));
  return { key: 'run', title: t('colony.sol_report_group_run'), icon: 'flag', lines };
}

function finale(state: GameState, t: Translate) {
  if (state.run.status === 'completed') {
    return {
      outcome: 'win',
      title: t('colony.sol_report_finale_win_title'),
      body: t('colony.sol_report_finale_win_body'),
    };
  }
  if (state.run.status !== 'failed') return null;
  const bodies: Partial<Record<string, string>> = {
    trust_collapse: 'run.run_failed_trust',
    time_limit: 'run.run_failed_time',
    nexus_debt: 'run.run_failed_nexus_debt',
    phase1_deadline: 'run.run_failed_phase1_deadline',
  };
  const body = bodies[String(state.run.failReason)] ?? 'colony.sol_report_finale_lose_body';
  return { outcome: 'lose', title: t('colony.sol_report_finale_lose_title'), body: t(body) };
}

function phase1Labels(state: GameState, t: Translate) {
  const hidden = ['harvester', 'housing', 'agrardom'];
  return phase1Criteria(state)
    .filter((c) => !hidden.includes(c.key))
    .map((c) => ({ ...c, label: t(`colony.sol_report_phase1_${c.key}`) }));
}

export function taskLabel(key: string, target: number, t: Translate): string {
  const pool: Partial<Record<string, Params>> = config.game.run.tasks;
  const params = pool[key] ?? {};
  const replace: Record<string, string> = { target: thousands(target) };
  for (const [name, value] of Object.entries(params)) {
    if (['category', 'horizon', 'type', 'target', 'opening'].includes(name)) continue;
    if (typeof value === 'number' && Number.isInteger(value)) replace[name] = thousands(value);
  }
  if (params.min_band !== undefined) {
    replace.min_band = t(`trust.band_${text(params.min_band)}`);
    if (!('threshold' in replace)) replace.threshold = replace.min_band;
  }
  if (key === 'task_expedition_coverage') {
    replace.min_difficulty = t(`missions.difficulty_${text(params.min_difficulty) || 'normal'}`);
  }
  return t(`run.${key}`, replace);
}

/** "Name: what to do" of a task as two texts; every task in the language files is written that way. */
function taskParts(label: string) {
  const [name = '', ...rest] = label.split(': ');
  const text = rest.join(': ');
  return { name, text: text.charAt(0).toUpperCase() + text.slice(1) };
}

export function phaseProgress(state: GameState, t: Translate) {
  if (state.run.status !== 'active') return { phase: 1, criteria: [] };
  if (state.run.phase === 1) return { phase: 1, criteria: phase1Labels(state, t) };

  return {
    phase: 2,
    objectives: state.run.objectives.map((o, index) => {
      const revealed = isRevealed(state, o, index);
      const label = revealed ? taskLabel(o.taskKey, o.target, t) : null;
      return {
        revealed,
        label,
        ...(label === null ? {} : taskParts(label)),
        current: o.current,
        target: o.target,
        done: o.completedAt !== null,
      };
    }),
  };
}

/** The report for the Sol change from `before` to `after`. */
export function solReport(before: GameState, after: GameState, t: Translate) {
  const atSol = after.events.filter((e) => e.tick === after.tick);
  const events: Events = <K extends EventName>(event: K) =>
    atSol.filter((e) => e.event === event).map((e) => (e.params ?? {}) as EventParams[K]);
  const sol = Math.max(1, after.tick);
  const ended = finale(after, t);

  const groups = [
    decay(before, after, events, t),
    happenings(before, after, events, t),
    production(before, after, t),
    colony(before, after, events, t),
    ended ? null : runLines(before, after, sol, t),
  ].filter((g): g is Group => g !== null);

  return {
    result_url: null,
    completed_sol: sol,
    next_sol: Math.min(config.game.run.tick_limit, after.tick + 1),
    run_status: after.run.status,
    finale: ended,
    groups,
    phase_progress: phaseProgress(after, t),
    phase_transition:
      events('run.phase1_complete').length > 0 ? { criteria: phase1Labels(after, t).map((c) => c.label) } : null,
  };
}
