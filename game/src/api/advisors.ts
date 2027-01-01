// The advisor screen (AdvisorController). Locally an advisor is addressed by its type: there is one per type.
import { config } from '../data.ts';
import { adviceList } from '../rules/advice.ts';
import { act, type Action } from '../rules/actions.ts';
import { apAvailable, isLocked } from '../rules/ap.ts';
import { levelOf } from '../rules/economy.ts';
import { BAR, COMMAND_CENTER, HANGAR, SCIENCELAB } from '../rules/ids.ts';
import type { GameState } from '../state.ts';
import { advisorEffects } from './gains.ts';
import type { Translate } from './i18n.ts';
import type { Ctx, Res, Routes } from './index.ts';
import type { RunEntry } from './session.ts';
import { hintView } from './shell.ts';

type Key = keyof typeof config.advisors;
const PATHS = [
  { building: SCIENCELAB, key: 'scientist', slug: 'sciencelab', name: 'sciencelab' },
  { building: HANGAR, key: 'pilot', slug: 'hangar', name: 'hangar' },
  { building: BAR, key: 'trader', slug: 'cantina', name: 'bar' },
] as const;
const RANKS: Partial<Record<string, string>> = { 1: 'Junior', 2: 'Senior', 3: 'Experte' };

export const rankName = (rank: number): string => RANKS[String(rank)] ?? '?';
export const apPerRank = (rank: number): number =>
  (config.game.advisor.ap_per_rank as Partial<Record<string, number>>)[String(rank)] ?? 1;

function slots(state: GameState, t: Translate, dismissed: readonly string[]) {
  const advice = adviceList(state, t);
  const upkeep: Partial<Record<string, number>> = config.game.advisor.upkeep;
  const promotion: Partial<Record<string, number>> = config.game.advisor.promotion_costs;
  const thresholds: Partial<Record<string, number>> = config.game.advisor.rank_thresholds;
  const cc = levelOf(state, COMMAND_CENTER);
  const built = state.buildings
    .filter((b) => b.level > 0 && b.placedAtTick !== null && PATHS.some((p) => p.building === b.buildingId))
    .sort((a, b) => (a.placedAtTick ?? 0) - (b.placedAtTick ?? 0) || a.buildingId - b.buildingId);
  const standing = [...new Set(built.map((b) => b.buildingId))].flatMap((id) => PATHS.filter((p) => p.building === id));
  // An advisor whose building is gone still costs upkeep, so the player can still dismiss them.
  const hired = PATHS.filter((p) => state.advisors.some((a) => a.personellId === config.advisors[p.key].id));
  const placed = [...new Set([...standing, ...hired])];
  const open = PATHS.filter((p) => !placed.includes(p));

  return [1, 2, 3, 4].map((position) => {
    const key: Key | undefined = position === 1 ? 'engineer' : placed[position - 2]?.key;
    if (key === undefined) {
      const preview = open[position - 2 - placed.length]?.key ?? null;
      return {
        position,
        key: `path_open_${String(position)}`,
        name: preview ? t(`advisors.${preview}`) : t('advisors.ui_path_advisor'),
        desc: t('advisors.desc_path_open'),
        personell_id: null,
        hire_cost: 0,
        junior_ap: 0,
        junior_upkeep: 0,
        cc_required: 2,
        state: cc < 2 ? 'locked' : 'empty',
        advisor: null,
        is_path_open: true,
        preview_advisor_key: preview,
        path_choices: open.map((p) => ({
          key: p.key,
          label: t(`advisors.path_label_${p.key}`),
          building: t(`techtree.building_${p.name}`),
          image_slug: p.slug,
          advisor: t(`advisors.${p.key}`),
          unlock: t(`advisors.path_unlock_${p.key}`),
          url: `/colony?build=${String(p.building)}`,
          desc: t(`advisors.path_choice_${p.key}`),
        })),
      };
    }

    const { id, credits } = config.advisors[key];
    const advisor = state.advisors.find((a) => a.personellId === id);
    const unavailable = advisor != null && isLocked(state, advisor);
    const threshold = advisor && advisor.rank < 3 ? (thresholds[String(advisor.rank)] ?? null) : null;
    return {
      position,
      key,
      name: t(`advisors.${key}`),
      desc: t(`advisors.${key}_desc`),
      personell_id: id,
      hire_cost: credits,
      junior_ap: apPerRank(1),
      junior_upkeep: upkeep['1'] ?? 10,
      cc_required: position,
      state: !advisor ? (cc < position ? 'locked' : 'empty') : unavailable ? 'unavailable' : 'active',
      advisor: advisor
        ? {
            id,
            rank: advisor.rank,
            rank_name: rankName(advisor.rank),
            ap_per_tick: apPerRank(advisor.rank),
            active_ticks: advisor.activeTicks,
            progress_pct: threshold === null ? 100 : Math.min(100, Math.round((advisor.activeTicks / threshold) * 100)),
            next_rank_ticks: threshold,
            promotion_cost: promotion[String(advisor.rank + 1)] ?? null,
            is_max_rank: advisor.rank >= 3,
            is_unavailable: unavailable,
            unavailable_until_tick: advisor.lockedUntilTick,
            upkeep: upkeep[String(advisor.rank)] ?? 10,
          }
        : null,
      advice: advice
        .filter((a) => a.advisor === key)
        .map((a) => ({ key: a.key, text: a.text, unread: !dismissed.includes(a.key) }))[0],
      gains: advisorEffects(key, advisor?.rank ?? 0, t),
      is_path_open: false,
      preview_advisor_key: null,
      path_choices: [],
      // Dismissed in this very Sol: hiring is refused until the next one (rules/actions.ts).
      dismissed_this_tick: state.dismissed.some((d) => d.personellId === id && d.tick === state.tick),
    };
  });
}

function screen(state: GameState, t: Translate, dismissed: readonly string[]) {
  const cc = levelOf(state, COMMAND_CENTER);
  const max = Math.min(cc, config.game.advisor.max_slots);
  const used = state.advisors.length;
  return { slots: slots(state, t, dismissed), slotInfo: { cc_level: cc, max, used, free: Math.max(0, max - used) } };
}

const notFound: Res = { status: 404, body: { message: 'Not Found' } };

function change(
  action: (ctx: Ctx) => Action,
  refuse: (error: string) => { status: number; key: string },
  withCredits: boolean,
) {
  return (ctx: Ctx): Res => {
    const run: RunEntry | null = ctx.session.run;
    if (run?.state.run.status !== 'active') return notFound;
    const outcome = act(run.state, action(ctx));
    if (!outcome.ok) {
      const { status, key } = refuse(outcome.error);
      return { status, body: { ok: false, error: outcome.error, message: ctx.t(`advisors.${key}`) } };
    }
    run.state = outcome.state;
    return {
      body: {
        ok: true,
        ...screen(run.state, ctx.t, ctx.session.profile.dismissed),
        ...(withCredits ? { credits: run.state.resources.credits } : {}),
        apAvailable: apAvailable(run.state),
        activeHint: hintView(run.state, ctx.session.profile, ctx.t),
      },
    };
  };
}

const HIRE_ERRORS = new Set([
  'duplicate',
  'slot_full',
  'insufficient_credits',
  'dismissed_this_tick',
  'path_building_missing',
]);
const PROMOTE_ERRORS: Partial<Record<string, string>> = {
  not_eligible: 'error_promotion_not_eligible',
  max_rank: 'error_promotion_max_rank',
  insufficient_credits: 'error_promotion_insufficient_credits',
};

export const advisorRoutes: Routes = {
  'GET /advisors': ({ session, t }) => {
    if (!session.run) return notFound;
    const upkeep: Partial<Record<string, number>> = config.game.advisor.upkeep;
    const { profile } = session;
    return {
      body: {
        ...screen(session.run.state, t, profile.dismissed),
        junior_upkeep: upkeep['1'] ?? 10,
        first_visit: profile.hintsEnabled && !profile.dismissed.includes('visit_advisors'),
      },
    };
  },
  'POST /advisors/hire': change(
    ({ body }) => ({ type: 'hire', personellId: Number((body as { personell_id?: unknown }).personell_id) }),
    (error) => ({ status: 422, key: HIRE_ERRORS.has(error) ? `error_${error}` : 'error_generic' }),
    true,
  ),
  'DELETE /advisors/:id': change(
    ({ params }) => ({ type: 'fire', personellId: Number(params.id) }),
    (error) =>
      error === 'advisor_locked'
        ? { status: 422, key: 'error_advisor_locked' }
        : { status: 404, key: 'error_not_found' },
    false,
  ),
  'POST /advisors/:id/promote': change(
    ({ params }) => ({ type: 'promote', personellId: Number(params.id) }),
    (error) => ({ status: error === 'not_found' ? 404 : 422, key: PROMOTE_ERRORS[error] ?? 'error_generic' }),
    true,
  ),
};
