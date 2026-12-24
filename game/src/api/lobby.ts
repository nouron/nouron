// Lobby, run lifecycle and result screen (LobbyController, RunResultController), for the one local player.
import { config } from '../data.ts';
import { generator } from '../rng.ts';
import { newRun } from '../rules/newRun.ts';
import { taskLabel } from '../rules/solReport.ts';
import type { Ctx, Res, Routes } from './index.ts';
import type { Profile, RunEntry } from './session.ts';

const notFound: Res = { status: 404, body: { message: 'Not Found' } };
const answer = (ok: boolean, message: string): Res => ({ status: ok ? 200 : 422, body: { ok, message } });
const open = (run: RunEntry | null) => (run?.state.run.status === 'active' ? run : null);

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I and O, they read like digits

/** The Nexus files a colony under a code such as "AC-721", drawn from the seed of the run. */
export function runName(seed: bigint): string {
  const rng = generator(seed);
  const letter = () => LETTERS.charAt(rng.getInt(0, LETTERS.length - 1));
  return `${letter()}${letter()}-${String(rng.getInt(100, 999))}`;
}

/** Runs from before the generated names may have none. */
export const nameOf = (run: { id: number; name: string }, t: Ctx['t']) =>
  run.name || t('lobby.run_number', { id: run.id });

function lobby(ctx: Ctx): Res {
  const { run, profile } = ctx.session;
  const current = open(run);
  const limit = config.game.run.tick_limit;
  const finished = [...profile.finishedRuns].reverse();
  return {
    body: {
      active: current
        ? [
            {
              id: current.id,
              colony_name: nameOf(current, ctx.t),
              current_sol: Math.min(limit, current.state.tick + 1),
              tick_limit: limit,
              started_at: current.startedAt,
            },
          ]
        : [],
      finishedRuns: finished.slice(0, 10).map((f) => ({
        id: f.id,
        name: nameOf(f, ctx.t),
        status: f.status,
        current_tick: f.tick,
        tick_limit: limit,
        ended_at: f.endedAt,
        completed_objectives: f.objectives.filter((o) => o.done).length,
        total_objectives: f.objectives.length,
        score: f.score,
      })),
      // Numbers on the cards that explain a run.
      rules: {
        sols: limit,
        deadline: config.game.run.phase1_deadline_sol,
        trust: config.game.run.trust_fail_threshold,
        debt: config.game.run.nexus_debt_fail_threshold,
      },
      allowMultiple: false,
      resultRunId: current ? null : (finished[0]?.id ?? null),
    },
  };
}

function create({ session, t, deps }: Ctx): Res {
  if (open(session.run)) return answer(false, t('run.new_run_active_exists'));
  const { profile }: { profile: Profile } = session;
  // Like Laravel (resetColonyToSol1 drops the user's preferences row): hints come back with every run.
  profile.dismissed = [];
  const seed = BigInt(deps.newSeed());
  session.run = {
    id: profile.nextRunId++,
    state: newRun(seed),
    name: runName(seed),
    startedAt: deps.today(),
    endedAt: null,
    lastSolDeltas: null,
    nexusReadUpTo: 0,
  };
  return answer(true, t('run.new_run_started'));
}

function abandon({ session, t, params }: Ctx): Res {
  const id = Number(params.id);
  const run = open(session.run);
  if (run?.id !== id) {
    return session.profile.finishedRuns.some((f) => f.id === id)
      ? answer(false, t('lobby.abandon_not_active'))
      : notFound;
  }
  run.state.run.status = 'failed';
  run.state.run.failReason = 'abandoned';
  return answer(true, t('lobby.abandon_success'));
}

function result({ session, t, params }: Ctx): Res {
  const id = Number(params.id);
  if (open(session.run)?.id === id) return { status: 409, body: { ok: false, error: 'run_not_finished' } };
  const run = session.profile.finishedRuns.find((f) => f.id === id);
  if (!run) return notFound;
  return {
    body: {
      id,
      status: run.status,
      fail_reason: run.failReason,
      score: run.score,
      current_tick: run.tick,
      tick_limit: config.game.run.tick_limit,
      objectives: run.objectives.map((o) => ({
        label: taskLabel(o.taskKey, o.target, t),
        current: o.current,
        target: o.target,
        pct: Math.min(100, Math.round((o.current / Math.max(1, o.target)) * 100)),
        done: o.done,
      })),
    },
  };
}

export const lobbyRoutes: Routes = {
  'GET /lobby': lobby,
  'POST /run/new': create,
  'POST /lobby/:id/abandon': abandon,
  'GET /run/:id/result': result,
};
