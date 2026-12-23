// Lobby, run lifecycle and result screen (LobbyController, RunResultController), for the one local player.
import { config } from '../data.ts';
import { newRun } from '../rules/newRun.ts';
import { taskLabel } from '../rules/solReport.ts';
import type { Ctx, Res, Routes } from './index.ts';
import type { Profile, RunEntry } from './session.ts';

const notFound: Res = { status: 404, body: { message: 'Not Found' } };
const answer = (ok: boolean, message: string): Res => ({ status: ok ? 200 : 422, body: { ok, message } });
const open = (run: RunEntry | null) => (run?.state.run.status === 'active' ? run : null);

function row(id: number, status: string, name: string, tick: number, ctx: Ctx) {
  const limit = config.game.run.tick_limit;
  return {
    id,
    status,
    colony_name: name || ctx.t('lobby.colony_unnamed'),
    current_tick: tick,
    current_sol: Math.min(limit, Math.max(1, tick + 1)),
    tick_limit: limit,
    supply_cap: null,
  };
}

function lobby(ctx: Ctx): Res {
  const { run, profile } = ctx.session;
  const current = open(run);
  const currentRow = current && {
    ...row(current.id, 'active', current.name, current.state.tick, ctx),
    started_at: current.startedAt,
    ended_at: null,
  };
  const finished = [...profile.finishedRuns].reverse();
  return {
    body: {
      active: currentRow?.started_at ? [currentRow] : [],
      pending: currentRow && !currentRow.started_at ? [currentRow] : [],
      finished: finished.map((f) => ({
        ...row(f.id, f.status, f.name, f.tick, ctx),
        started_at: f.startedAt,
        ended_at: f.endedAt,
      })),
      finishedRuns: finished.slice(0, 10).map((f) => ({
        id: f.id,
        status: f.status,
        current_tick: f.tick,
        tick_limit: config.game.run.tick_limit,
        ended_at: f.endedAt,
        completed_objectives: f.objectives.filter((o) => o.done).length,
        total_objectives: f.objectives.length,
        score: f.score,
      })),
      // Numbers on the cards that explain a run.
      rules: {
        sols: config.game.run.tick_limit,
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
  session.run = {
    id: profile.nextRunId++,
    state: newRun(BigInt(deps.newSeed())),
    name: '',
    startedAt: null,
    endedAt: null,
    lastSolDeltas: null,
    nexusReadUpTo: 0,
  };
  return answer(true, t('run.new_run_started'));
}

function start({ session, deps }: Ctx): Res {
  const run = open(session.run);
  if (run?.startedAt !== null) return notFound;
  run.startedAt = deps.today();
  return { body: { ok: true } };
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

function rename({ session, t, body }: Ctx): Res {
  const run = open(session.run);
  if (!run) return notFound;
  const { name } = (body ?? {}) as { name?: unknown };
  if (
    typeof name !== 'string' ||
    Array.from(name).length < 2 ||
    Array.from(name).length > 50 ||
    /[<>{}[\]]/.test(name)
  ) {
    const message = t('validation.regex', { attribute: 'name' });
    return { status: 422, body: { message, errors: { name: [message] } } };
  }
  run.name = name;
  return { body: { ok: true } };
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
  'POST /lobby/start': start,
  'POST /lobby/:id/abandon': abandon,
  'PATCH /colony/name': rename,
  'GET /run/:id/result': result,
};
