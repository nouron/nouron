// The comm log (CommLogController) and the character codex (UserController::codexData).
import { buildingById, config, reference } from '../data.ts';
import { isLocked } from '../rules/ap.ts';
import { workingLevel } from '../rules/economy.ts';
import { HARVESTER, SCIENCELAB } from '../rules/ids.ts';
import { openRequest } from '../rules/nexusEffects.ts';
import { sanctionOpen, sanctionTerms } from '../rules/objectives.ts';
import type { EventName, GameEvent as Event } from '../events.ts';
import type { GameState } from '../state.ts';
import type { Texts, Translate } from './i18n.ts';
import type { Ctx, Res, Routes } from './index.ts';
import { alreadyCounted } from './session.ts';

type Params = Record<string, unknown>;
type Segment = Record<string, unknown>;

const NEXUS_EVENTS = new Set<EventName>([
  'run.nexus_warning_sol30',
  'run.nexus_warning_sol50',
  'run.nexus_supply_drop',
  'run.nexus_trust_critical',
  'run.nexus_debt_warning',
  'run.nexus_home_channel',
  'run.nexus_notice_sol50',
  'run.nexus_request',
  'run.nexus_request_accepted',
  'run.nexus_request_refused',
  'run.nexus_request_lapsed',
  'run.nexus_sanction_sol65',
  'run.nexus_sanction_fee',
  'run.nexus_sanction_withdrawn',
  'run.nexus_sanction_lapsed',
  'run.nexus_countdown_sol80',
  'run.nexus_phase1_warning',
  'run.run_completed',
  'run.run_failed_trust',
  'run.run_failed_nexus_debt',
  'run.run_failed_time',
  'run.run_failed_phase1_deadline',
  'run.phase1_complete',
]);
const isNexus = (e: Event): boolean => e.area === 'nexus' || NEXUS_EVENTS.has(e.event);

/** The open answer to a missed checkpoint, shown on the Nexus radio. */
function sanctionView(state: GameState, t: Translate) {
  if (!sanctionOpen(state) || state.run.status !== 'active') return null;
  const { fee, lock_sols_chosen, lock_sols_unanswered } = sanctionTerms();
  return {
    fee,
    sols: lock_sols_chosen,
    unanswered_sols: lock_sols_unanswered,
    advisors: state.advisors
      .filter((a) => !isLocked(state, a))
      .map((a) => {
        const key = Object.entries(config.advisors).find(([, c]) => c.id === a.personellId)?.[0] ?? '';
        return { personell_id: a.personellId, name: t(`advisors.${key}`), rank: a.rank };
      }),
  };
}

/** Colour of a Nexus badge; it hangs on the event, so every language gets the same one. */
function badgeTone(event: string): string {
  if (event === 'run.run_completed') return 'success';
  if (/^run\.(run_failed|nexus_sanction)_/.test(event)) return 'danger';
  if (['run.nexus_warning_sol50', 'run.nexus_trust_critical', 'run.nexus_countdown_sol80'].includes(event)) {
    return 'critical';
  }
  return ['run.nexus_warning_sol30', 'run.nexus_phase1_warning', 'run.nexus_debt_warning'].includes(event)
    ? 'warning'
    : 'neutral';
}

/** Only messages from Nexus can be unread, and not what the player just answered. */
export const unreadNexus = (run: { state: GameState; nexusReadUpTo: number }): number =>
  run.state.events.slice(run.nexusReadUpTo).filter((e) => isNexus(e) && !OWN_ANSWERS.includes(e.event)).length;

const OWN_ANSWERS = ['run.nexus_request_accepted', 'run.nexus_request_refused'];

const lookup = (texts: Texts, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Texts | undefined)?.[part], texts);

const num = (value: unknown): number => (typeof value === 'number' ? value : 0);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
/** The Sol the header shows at this tick. */
const solOf = (tick: number): number => Math.min(config.game.run.tick_limit, tick + 1);
const seg = (value: string): Segment => ({ type: 'text', value });
const amount = (abbr: string, value: number, variant = 'res'): Segment => ({ type: 'amount', abbr, value, variant });
const REWARD_ABBR: Partial<Record<string, string>> = { credits: 'CR', regolith: 'RG', compounds: 'CO', organics: 'OR' };
function describe(e: Event, t: Translate, texts: Texts, lab: boolean): Segment[] {
  const { event, params: p } = e;
  const desc = (key: string, params: Record<string, string | number> = {}) => t(`comm_log.desc.${key}`, params);
  // Laravel echoes a missing key back; the local translator may do the same or return nothing.
  const name = (key: string): string => {
    const known = t(`techtree.${key}`);
    return known === `techtree.${key}` ? key : known;
  };
  const building = (id: number) => seg(name(buildingById(id).name));

  /** "What happened: 180 CR, 2 sectors charted." */
  const withYield = (text: string, rewards: Params): Segment[] => {
    const parts = Object.entries(rewards).flatMap(([type, raw]): Segment[] => {
      const n = num(raw);
      const abbr = REWARD_ABBR[type];
      if (n === 0) return [];
      if (abbr) return [amount(abbr, n)];
      if (type === 'trust')
        return [seg(`${t('missions.reward_trust')}${lab ? ` ${n > 0 ? '+' : ''}${String(n)}` : ''}`)];
      if (type === 'reveal_tiles') return [seg(desc(n === 1 ? 'sector_charted' : 'sectors_charted', { count: n }))];
      return [];
    });
    if (!parts.length) return [seg(`${text}.`)];
    return [seg(`${text}: `), ...parts.flatMap((part, i) => (i > 0 ? [seg(', '), part] : [part])), seg('.')];
  };

  const goods = (id: unknown, value: unknown): Segment =>
    amount(reference.resources.find((r) => r.id === id)?.abbreviation ?? '', num(value));
  const price = (cost: number): Segment[] => [seg(t('comm_log.seg_for')), amount('CR', cost)];

  switch (event) {
    case 'colony.building_placed':
      // There is one harvester from the start: placing it again means moving it.
      return [
        building(p.building_id),
        seg(t(p.building_id === HARVESTER ? 'comm_log.seg_moved' : 'comm_log.seg_placed')),
      ];
    case 'colony.building_invested':
      return [
        amount('AP', num(p.ap_spend), 'ap'),
        seg(t('comm_log.seg_in')),
        building(p.building_id),
        seg(p.level_up ? t('comm_log.seg_invested_done', { level: num(p.new_level) }) : t('comm_log.seg_invested')),
      ];
    case 'colony.building_repaired':
      return [
        building(p.building_id),
        seg(
          t('comm_log.seg_repaired', {
            current: Math.trunc(num(p.status_points)),
            max: num(p.max_status_points) || '?',
          }),
        ),
      ];
    case 'colony.pathdepth_invested': {
      const character = p.kind === 'character';
      const key = str(p.key);
      const characters: Partial<Record<string, { name?: string | null }>> = config.characters;
      return [
        amount('AP', num(p.ap_spend), 'ap'),
        seg(
          ` ${desc(`pathdepth_${character ? 'character' : 'family'}${p.leveled_up ? '_levelup' : ''}`, {
            name: character ? (key in characters ? (characters[key]?.name ?? '') : key) : t(`pathdepth.family_${key}`),
            level: num(p.level),
          })}`,
        ),
      ];
    }
    case 'knowledge.bonus_progress':
    case 'knowledge.bonus_breakthrough':
    case 'knowledge.bonus_lapsed': {
      const source = str(p.source);
      const characters: Partial<Record<string, { name?: string | null; role: string }>> = config.characters;
      const character = characters[source];
      const mission = `missions.mission_${source}_name`;
      const who = character
        ? (character.name ?? t(`characters.role_${source}`))
        : lookup(texts, mission) === undefined
          ? source
          : t(mission);
      const key = str(p.knowledge_key);
      const knowledge = key ? name(`knowledge_${key}`) : '?';
      const reason = str(p.block_reason);
      if (event === 'knowledge.bonus_lapsed') {
        return [
          seg(
            desc('knowledge_bonus_lapsed', {
              ap: num(p.ap_forfeited),
              name: who,
              knowledge,
              reason: t(`knowledge.bonus_wait_${reason || 'order_failed'}`),
            }),
          ),
        ];
      }
      let text = desc(`knowledge_bonus${p.leveled_up ? '_breakthrough' : ''}`, {
        name: who,
        knowledge,
        level: num(p.level),
      });
      if (num(p.ap_forfeited) > 0 && reason) {
        text += ` ${desc('knowledge_bonus_forfeited', { ap: num(p.ap_forfeited), reason: t(`knowledge.bonus_wait_${reason}`) })}`;
      }
      return [amount('AP', num(p.ap_invested), 'ap'), seg(` ${text}`)];
    }
    case 'colony.tile_explored':
      return [seg(desc('tile_explored'))];
    case 'colony.tile_deep_scanned':
      return [seg(desc('tile_deep_scanned'))];
    case 'colony.tile_salvaged':
      return withYield(desc('tile_salvaged_done'), { regolith: p.rg, compounds: p.compounds });
    case 'colony.building_broken':
      return [building(p.building_id), seg(t('comm_log.seg_broken'))];
    case 'techtree.level_down': {
      const level = num(p.new_level);
      return [building(p.tech_id), seg(t('comm_log.seg_level_down', { level }))];
    }
    case 'techtree.advisor_hired': {
      const type = str(p.advisor_type);
      const known = t(`techtree.${type}`);
      const label = known === `techtree.${type}` ? t(`advisors.${type}`) : known;
      const cost = num(p.credits_cost);
      return cost > 0
        ? [seg(label), seg(t('comm_log.seg_hired_cost')), amount('CR', cost), seg('.')]
        : [seg(label), seg(t('comm_log.seg_hired'))];
    }
    case 'trade.bar_accepted':
      return [
        goods(p.give_resource_id, p.give_amount),
        seg(t('comm_log.seg_trade_for')),
        goods(p.get_resource_id, p.get_amount),
        seg(t('comm_log.seg_trade_done')),
      ];
    case 'trade.merchant_purchase': {
      if (!p.item) return [];
      const item = t(`colony.merchant_item_${p.item}`, { sp: config.game.merchant.items.repair_kit.sp_amount });
      return [seg(`${desc('merchant_purchase')}: ${item}`), ...price(p.cost), seg('.')];
    }
    case 'colony.building_secured':
      return p.building_id ? [building(p.building_id), seg(t('comm_log.seg_secured'))] : [];
    case 'colony.nexus_delivery':
      return p.regolith ? withYield(desc('nexus_delivery'), p) : [];
    case 'colony.compounds_imported':
      return p.amount
        ? [seg(`${desc('compounds_imported')}: `), amount('CO', p.amount), ...price(p.cost), seg('.')]
        : [];
    case 'colony.nexus_import_requested':
      return p.amount
        ? [
            seg(`${desc('nexus_import_requested')}: `),
            goods(p.resource_id, p.amount),
            ...price(p.cost),
            seg(t('comm_log.seg_arrives', { sol: solOf(num(p.arrives)) })),
          ]
        : [];
    case 'colony.nexus_import_delivered':
      return p.amount ? [seg(`${desc('nexus_import_delivered')}: `), goods(p.resource_id, p.amount), seg('.')] : [];
    case 'colony.nexus_repayment':
      return p.cost ? [seg(`${desc('nexus_repayment')}: `), amount('CR', p.cost), seg('.')] : [];
    case 'merchant.visit':
      return [seg(desc('merchant_visit'))];
    case 'hangar.mission_completed':
    case 'hangar.mission_failed':
    case 'hangar.mission_aborted': {
      const key = `missions.${str(p.mission_key)}_name`;
      if (lookup(texts, key) === undefined) return [];
      if ('find_missing' in p) return [seg(`${t('missions.sol_report_find_missing')}.`)];
      return withYield(desc(event.replace('hangar.', ''), { name: t(key) }), 'rewards' in p ? p.rewards : {});
    }
    case 'encounter.storm_warning':
      return [seg(desc('storm_warning_colony'))];
    case 'encounter.storm_resolved': {
      const counts = p.counts;
      return [
        seg(
          desc('storm_resolved', {
            abgewehrt: num(counts.abgewehrt),
            beschaedigt: num(counts.beschaedigt),
            kritisch: num(counts.kritisch),
          }),
        ),
      ];
    }
    case 'encounter.instability_triggered':
      return [
        seg(
          desc('instability_triggered', { sols: num(p.outage_sols) || config.game.encounter.instability.outage_sols }),
        ),
      ];
    case 'encounter.plague_triggered':
      return [seg(desc('plague_triggered'))];
    case 'colony.passive_credits':
      return [
        seg(`${t('colony.sol_report_passive_credits')}: `),
        amount('CR', num(p.total)),
        seg(t('comm_log.seg_received')),
      ];
    case 'colony.home_channel_opened':
      return [seg(desc('home_channel_opened'))];
    case 'colony.stipend_purchased':
      return [
        seg(`${t('colony.stipend_button')} (${p.tier ? t(`colony.stipend_tier_${str(p.tier)}`) : '?'}): `),
        amount('CR', num(p.cost)),
        seg(t('comm_log.seg_paid_out')),
      ];
    default:
      return [];
  }
}

/** What repeated clicks on one building or training have in common. */
type Clicked = { ap_spend?: number; level_up?: boolean };

/** Neighbouring entries of one Sol that belong together become one line. */
function collapse<E extends Event>(events: E[]): E[] {
  const key = (e: Event): string | null =>
    e.event === 'colony.tile_explored' || e.event === 'colony.tile_deep_scanned'
      ? `${String(e.tick)}:${e.event}`
      : e.event === 'colony.building_invested'
        ? `${String(e.tick)}:${String(e.params.building_id)}:${String(e.params.instance_id)}`
        : e.event === 'colony.pathdepth_invested'
          ? // A click that reached a new level stays its own line.
            `${String(e.tick)}:${str(e.params.kind)}:${str(e.params.key)}:${String(e.params.leveled_up)}`
          : null;
  const result: E[] = [];
  let previous: string | null = null;
  for (const e of events) {
    const current = key(e);
    const last = result.at(-1);
    if (current !== null && current === previous && last) {
      const params = e.params as Clicked | undefined;
      const newer = last.params as Clicked | undefined;
      if (params?.ap_spend !== undefined) {
        // Newest first: a level reached by an earlier click must survive in the joined line.
        const level = params.level_up === true && newer?.level_up !== true ? params : {};
        result[result.length - 1] = {
          ...last,
          params: { ...newer, ...level, ap_spend: num(newer?.ap_spend) + params.ap_spend },
        };
      }
    } else result.push(e);
    previous = current;
  }
  return result;
}

function commLog({ session, query, t, deps }: Ctx): Res {
  const { run } = session;
  if (!run) return { status: 404, body: { message: 'Not Found' } };
  const { texts } = deps;
  // The pages key their lists by id; offline that is the position in the save.
  const newest = run.state.events
    .map((e, i) => ({ ...e, id: i + 1 }))
    .reverse()
    .sort((a, b) => b.tick - a.tick);
  // Exact trust is what the laboratory gives (see the command center).
  const lab = workingLevel(run.state, SCIENCELAB) >= 1;
  const entry = (e: Event & { id?: number }) => ({
    id: e.id,
    sol: solOf(e.tick),
    event: e.event,
    area: e.area,
    // An older save may lack the details of an event.
    segments: describe({ ...e, params: e.params ?? {} } as Event, t, texts, lab),
  });

  if (query.tab === 'nexus') {
    run.nexusReadUpTo = run.state.events.length;
    // The last request, as long as Nexus waits for the answer.
    const open = openRequest(run.state) && newest.find((e) => e.event === 'run.nexus_request')?.id;
    const has = (key: string) => lookup(texts, key) !== undefined;
    return {
      body: {
        tab: 'nexus',
        sanction: sanctionView(run.state, t),
        entries: newest.filter(isNexus).map((e) => {
          const key = `comm_log.nexus_events.${e.event}`;
          const answered = e.event === 'run.nexus_request' && e.id !== open;
          const badge = has(`${key}.badge`) && !answered ? t(`${key}.badge`) : null;
          // A request reads differently for each kind.
          const kind = `${key}.body_${str((e.params as Params | undefined)?.kind)}`;
          return {
            ...entry(e),
            open: e.id === open,
            title: has(`${key}.title`) ? t(`${key}.title`) : e.event,
            body: has(kind) ? t(kind) : has(`${key}.body`) ? t(`${key}.body`) : null,
            badge,
            badge_class: `comm-nexus-badge--${badgeTone(e.event)}`,
          };
        }),
        unreadCount: 0,
      },
    };
  }

  const shown = newest.filter(
    (e) => !isNexus(e) && e.event !== 'run.sol_advanced' && !e.event.startsWith('onboarding'),
  );
  return {
    body: {
      tab: 'log',
      entries: collapse(shown).map((e) => {
        const key = `comm_log.events.${e.event}`;
        return {
          ...entry(e),
          text: lookup(texts, key) === undefined ? e.event : t(key),
        };
      }),
      unreadCount: unreadNexus(run),
    },
  };
}

function codex({ session }: Ctx): Res {
  const max = config.game.character_codex.entries_per_character;
  const characters: Partial<Record<string, { name?: string | null; role?: string }>> = config.characters;
  const running = session.run?.endedAt === null && !alreadyCounted(session) ? session.run.state.cantina.codex : {};
  return {
    body: {
      characters: Object.entries(characters).map(([key, character]) => {
        // Finished runs are in the profile, the running one still counts for itself.
        const n = Math.min(max, (session.profile.codex[key] ?? 0) + (running[key] ?? 0));
        return {
          slug: key,
          name: character?.name ?? null,
          role: character?.role ?? null,
          unlocked: Array.from({ length: n }, (_, i) => i + 1),
          max_entries: max,
        };
      }),
    },
  };
}

export const logRoutes: Routes = {
  'GET /comm-log': commLog,
  'GET /codex': codex,
};
