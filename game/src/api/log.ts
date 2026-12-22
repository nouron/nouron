// The comm log (CommLogController) and the character codex (UserController::codexData).
import { buildingById, config, reference } from '../data.ts';
import { isLocked } from '../rules/ap.ts';
import { sanctionOpen, sanctionTerms } from '../rules/objectives.ts';
import type { GameState } from '../state.ts';
import type { Texts, Translate } from './i18n.ts';
import type { Ctx, Res, Routes } from './index.ts';

type Event = GameState['events'][number];
type Params = Record<string, unknown>;
type Segment = Record<string, unknown>;

const NEXUS_EVENTS = new Set([
  'run.nexus_warning_sol30',
  'run.nexus_warning_sol50',
  'run.nexus_trust_critical',
  'run.nexus_notice_sol50',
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

/** Only messages from Nexus can be unread. */
export const unreadNexus = (run: { state: GameState; nexusReadUpTo: number }): number =>
  run.state.events.slice(run.nexusReadUpTo).filter(isNexus).length;

const lookup = (texts: Texts, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Texts | undefined)?.[part], texts);

const num = (value: unknown): number => (typeof value === 'number' ? value : 0);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const seg = (value: string): Segment => ({ type: 'text', value });
const amount = (abbr: string, value: number, variant = 'res'): Segment => ({ type: 'amount', abbr, value, variant });
const entity = (type: string, key: string, label: string, tooltip: Params | []): Segment => ({
  type,
  key,
  label,
  tooltip,
});

function describe(e: Event, t: Translate, texts: Texts): Segment[] {
  const p: Params = e.params ?? {};
  const desc = (key: string, params: Record<string, string | number> = {}) => t(`comm_log.desc.${key}`, params);
  // Laravel echoes a missing key back; the local translator may do the same or return nothing.
  const name = (key: string): string => {
    const known = t(`techtree.${key}`);
    return known === `techtree.${key}` ? key : known;
  };
  const building = (id: number, level: number | null): Segment => {
    const key = buildingById(id).name;
    const instance = num(p.instance_id);
    return entity('building', key, name(key), {
      level,
      link: `/colony?building=${String(id)}${instance > 0 ? `&instance=${String(instance)}` : ''}`,
      link_label: t('entity_chip.label_tile_link'),
    });
  };
  const id = num(p.building_id);

  switch (e.event) {
    case 'colony.building_placed':
      return [building(id, null), seg(t('comm_log.seg_placed'))];
    case 'colony.building_invested':
      return [
        amount('AP', num(p.ap_spend), 'ap'),
        seg(t('comm_log.seg_in')),
        building(id, p.level_up === true ? num(p.new_level) : null),
        seg(
          p.level_up === true
            ? t('comm_log.seg_invested_done', { level: num(p.new_level) })
            : t('comm_log.seg_invested'),
        ),
      ];
    case 'colony.building_repaired':
      return [
        building(id, null),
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
          ` ${desc(`pathdepth_${character ? 'character' : 'family'}${p.leveled_up === true ? '_levelup' : ''}`, {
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
      const knowledge = key ? t(`knowledge.${key}`) : '?';
      const reason = str(p.block_reason);
      if (e.event === 'knowledge.bonus_lapsed') {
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
      let text = desc(`knowledge_bonus${p.leveled_up === true ? '_breakthrough' : ''}`, {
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
      return [seg(desc(p.completed === true ? 'tile_salvaged_done' : 'tile_salvaged'))];
    case 'colony.renamed':
      return [seg(desc('colony_renamed'))];
    case 'techtree.level_down': {
      const level = num(p.new_level);
      const chip =
        p.entity_type === 'knowledge'
          ? entity('knowledge', str(p.entity_name), name(str(p.entity_name)), { level, link: '/nexus-db' })
          : building(num(p.tech_id), level);
      return [seg(t('comm_log.seg_level_of')), chip, seg(t('comm_log.seg_level_down', { level }))];
    }
    case 'techtree.advisor_hired': {
      const type = str(p.advisor_type);
      const known = t(`techtree.${type}`);
      const label = known === `techtree.${type}` ? t(`advisors.${type}`) : known;
      const chip = entity('advisor', type, label, { link: '/nexus-db' });
      const cost = num(p.credits_cost);
      return cost > 0
        ? [chip, seg(t('comm_log.seg_hired_cost')), amount('CR', -cost), seg('.')]
        : [chip, seg(t('comm_log.seg_hired'))];
    }
    case 'trade.bar_accepted': {
      const resource = (value: unknown): Segment => {
        const row = reference.resources.find((r) => r.id === value);
        const key = row?.name ?? `res_${String(num(value))}`;
        return entity('resource', key, t(`resources.${key}`), []);
      };
      return [
        seg(`${String(num(p.give_amount))} `),
        resource(p.give_resource_id),
        seg(`${t('comm_log.seg_trade_for')}${String(num(p.get_amount))} `),
        resource(p.get_resource_id),
        seg(t('comm_log.seg_trade_done')),
      ];
    }
    case 'trade.merchant_purchase':
      return [seg(desc('merchant_purchase'))];
    case 'merchant.visit':
      return [seg(desc('merchant_visit'))];
    case 'encounter.storm_warning':
      return [seg(desc('storm_warning_colony'))];
    case 'encounter.storm_resolved': {
      const counts = (p.counts ?? {}) as Params;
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
      return [seg(desc('instability_triggered', { sols: config.game.encounter.instability.outage_sols }))];
    case 'encounter.plague_triggered':
      return [seg(desc('plague_triggered'))];
    case 'colony.passive_credits':
      return [
        seg(`${t('colony.sol_report_passive_credits')}: `),
        amount('CR', num(p.total)),
        seg(t('comm_log.seg_received')),
      ];
    case 'colony.stipend_purchased':
      return [
        seg(`${t('colony.stipend_button')} (${p.tier ? t(`colony.stipend_tier_${str(p.tier)}`) : '?'}): `),
        amount('CR', -num(p.cost)),
        seg(t('comm_log.seg_paid_out')),
      ];
    default:
      return [];
  }
}

/** Neighbouring entries of one Sol that belong together become one line. */
function collapse<E extends Event>(events: E[]): E[] {
  const key = (e: Event): string | null =>
    e.event === 'colony.tile_explored'
      ? `${String(e.tick)}:explored`
      : e.event === 'colony.building_invested'
        ? `${String(e.tick)}:${String(e.params?.building_id)}:${String(e.params?.instance_id)}`
        : e.event === 'colony.pathdepth_invested'
          ? // A click that reached a new level stays its own line.
            `${String(e.tick)}:${str(e.params?.kind)}:${str(e.params?.key)}:${String(e.params?.leveled_up)}`
          : null;
  const result: E[] = [];
  let previous: string | null = null;
  for (const e of events) {
    const current = key(e);
    const last = result.at(-1);
    if (current !== null && current === previous && last) {
      if (e.event !== 'colony.tile_explored') {
        result[result.length - 1] = {
          ...last,
          params: { ...last.params, ap_spend: num(last.params?.ap_spend) + num(e.params?.ap_spend) },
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
  const entry = (e: Event & { id?: number }) => ({
    id: e.id,
    sol: e.tick,
    event: e.event,
    area: e.area,
    segments: describe(e, t, texts),
  });

  if (query.tab === 'nexus') {
    run.nexusReadUpTo = run.state.events.length;
    const has = (key: string) => lookup(texts, key) !== undefined;
    return {
      body: {
        tab: 'nexus',
        sanction: sanctionView(run.state, t),
        entries: newest.filter(isNexus).map((e) => {
          const key = `comm_log.nexus_events.${e.event}`;
          const badge = has(`${key}.badge`) ? t(`${key}.badge`) : null;
          const raw = lookup(texts, `${key}.badge`);
          return {
            ...entry(e),
            title: has(`${key}.title`) ? t(`${key}.title`) : e.event,
            body: has(`${key}.body`) ? t(`${key}.body`) : null,
            badge,
            badge_class: `comm-nexus-badge--${badge && typeof raw === 'string' ? slug(badge) : 'neutral'}`,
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
        const icon = t(`comm_log.area_icons.${e.area}`);
        const key = `comm_log.events.${e.event}`;
        return {
          ...entry(e),
          icon: icon.startsWith('bi-') ? icon : 'bi-journal-text',
          text: lookup(texts, key) === undefined ? e.event : t(key),
        };
      }),
      unreadCount: unreadNexus(run),
    },
  };
}

/** Laravel's Str::slug, as far as badge labels need it. */
const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .replace(/_/g, '-')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-|-$/g, '');

function codex({ session }: Ctx): Res {
  const max = config.game.character_codex.entries_per_character;
  const characters: Partial<Record<string, { name?: string | null; role?: string }>> = config.characters;
  return {
    body: {
      characters: Object.entries(characters).map(([key, character]) => {
        // Finished runs are in the profile, the running one still counts for itself.
        const n = Math.min(
          max,
          (session.profile.codex[key] ?? 0) +
            (session.run?.endedAt === null ? (session.run.state.cantina.codex[key] ?? 0) : 0),
        );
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
