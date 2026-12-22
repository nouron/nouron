// The Nexus sanction as a choice (spec 2026-12-22-nexus-sanktion-wahl).
import { rules, sanctionAnswer } from '../bot/legacy.ts';
import { namedProfile } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';
import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import { playSol } from '../bot/loop.ts';
import { config } from '../src/data.ts';
import { act, type Action } from '../src/rules/actions.ts';
import { apAvailable, isLocked } from '../src/rules/ap.ts';
import { newRun } from '../src/rules/newRun.ts';
import { nexusCheckpoint } from '../src/rules/objectives.ts';
import type { GameState } from '../src/state.ts';
import { build, hire, openTask } from './stateHelpers.ts';

const checkpoints = config.game.run.nexus_checkpoints;
const { fee, lock_sols_chosen, lock_sols_unanswered } = checkpoints[65].sanction;
const ENGINEER = config.advisors.engineer.id;

/** A colony in phase 2, `sol` Sols in, with a task far from done. */
function behind(sol: number, advisors: number[] = [ENGINEER], current = 0): GameState {
  const state = newRun(7n);
  build(state, 25, 3);
  for (const id of advisors) hire(state, id, 2);
  state.run.phase = 2;
  state.run.phase2StartTick = 10;
  state.tick = 10 + sol;
  openTask(state, 'task_senior_advisors', 10);
  for (const o of state.run.objectives) o.current = current;
  return state;
}

const sanctioned = (advisors?: number[]) => {
  const state = behind(65, advisors);
  nexusCheckpoint(state);
  return state;
};

const ok = (state: GameState, action: Action): GameState => {
  const result = act(state, action);
  if (!result.ok) throw new RuleError(result.error);
  return result.state;
};
const answer = (personellId?: number): Action =>
  personellId === undefined
    ? { type: 'answerSanction', choice: 'fee' }
    : { type: 'answerSanction', choice: 'advisor', personellId };

describe('a missed last checkpoint', () => {
  it('asks for an answer and takes nothing yet', () => {
    const state = sanctioned();
    expect(state.sanction).toEqual({ tick: state.tick, personellId: null });
    expect(state.advisors[0]?.lockedUntilTick).toBeNull();
  });

  it('with no advisor hired only charges the fee', () => {
    const before = behind(65, []).resources.credits;
    const state = sanctioned([]);
    expect(state.sanction).toBeNull();
    expect(state.resources.credits).toBe(before - fee);
  });

  it('paid in Credits, the missing part goes on the Nexus debt', () => {
    const state = sanctioned();
    state.resources.credits = 100;
    const debt = state.run.nexusDebt;
    const after = ok(state, answer());
    expect([after.resources.credits, after.run.nexusDebt]).toEqual([0, debt + fee - 100]);
    expect(after.sanction).toBeNull();
    expect(after.advisors[0]?.lockedUntilTick).toBeNull();
  });

  it('keeps the chosen advisor for this Sol and takes them for the three full ones after it', () => {
    const state = sanctioned();
    let after = ok(state, answer(ENGINEER));
    expect(after.resources.credits).toBe(state.resources.credits);
    expect(apAvailable(after)).toBe(apAvailable(state));
    for (let i = 1; i <= lock_sols_chosen; i++) {
      after = ok(after, { type: 'endSol' });
      expect(after.advisors.some((x) => isLocked(after, x))).toBe(true);
    }
    after = ok(after, { type: 'endSol' });
    expect(after.advisors.some((x) => isLocked(after, x))).toBe(false);
  });

  it('takes one answer only, and the named advisor cannot be dismissed any more', () => {
    const after = ok(sanctioned(), answer(ENGINEER));
    expect(act(after, answer())).toMatchObject({ ok: false, error: 'no_sanction' });
    expect(act(after, { type: 'fire', personellId: ENGINEER })).toMatchObject({ ok: false, error: 'advisor_locked' });
  });

  it('takes an advisor for longer when the Sol ends without an answer', () => {
    const state = sanctioned();
    let after = ok(state, { type: 'endSol' });
    expect(after.sanction).toBeNull();
    for (let i = 1; i <= lock_sols_unanswered; i++) {
      expect(after.advisors.some((a) => isLocked(after, a))).toBe(true);
      after = ok(after, { type: 'endSol' });
    }
    expect(after.advisors.some((a) => isLocked(after, a))).toBe(false);
  });

  it('cannot be dodged by dismissing everybody: then the fee falls due', () => {
    const state = ok(sanctioned(), { type: 'fire', personellId: ENGINEER });
    state.resources.credits = fee * 3;
    const debt = state.run.nexusDebt;
    const after = ok(state, { type: 'endSol' });
    expect(after.sanction).toBeNull();
    expect(after.events.map((e) => e.event)).toContain('run.nexus_sanction_fee');
    expect(after.run.nexusDebt).toBe(debt);
  });

  it('refuses an answer nobody asked for and an unknown advisor', () => {
    expect(act(behind(64), answer())).toMatchObject({ ok: false, error: 'no_sanction' });
    expect(act(sanctioned(), answer(config.advisors.pilot.id))).toMatchObject({
      ok: false,
      error: 'advisor_not_found',
    });
  });
});

describe('refusals', () => {
  const send = async (state: GameState, method: string, path: string, body: Record<string, unknown>) => {
    const store = memorySessionStore(
      JSON.stringify({
        run: { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
        profile: emptyProfile(),
      }),
    );
    const api = createLocalApi({ store, texts: de, newSeed: () => 7, today: () => 'today' }, routes);
    return (await api.handle(method, path, body)).body as { message: string };
  };

  it('are told in words', async () => {
    const gone = ok(sanctioned(), answer(ENGINEER));
    const fired = await send(gone, 'DELETE', `/advisors/${String(ENGINEER)}`, {});
    expect(fired.message).toBe(de.advisors.error_advisor_locked);
    expect((await send(behind(64), 'POST', '/nexus/sanction', { choice: 'fee' })).message).toBe(de.colony.no_sanction);
  });
});

describe('the notice at the second checkpoint', () => {
  it('announces the sanction to a colony that is on course', () => {
    const state = behind(50, [ENGINEER], 8);
    openTask(state, 'task_research_lead', 10);
    for (const o of state.run.objectives) o.current = 8;
    nexusCheckpoint(state);
    expect(state.events.map((e) => e.event)).toContain('run.nexus_notice_sol50');
  });
});

describe('the Nexus radio', () => {
  const api = (state: GameState) =>
    createLocalApi(
      {
        store: memorySessionStore(
          JSON.stringify({
            run: { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
            profile: emptyProfile(),
          }),
        ),
        texts: {},
        translate: (k: string) => k,
        newSeed: () => 7,
        today: () => 'today',
      },
      routes,
    );
  const radio = async (handle: ReturnType<typeof api>) =>
    (await handle.handle('GET', '/comm-log?tab=nexus', null)).body as {
      sanction: { fee: number; sols: number; advisors: { personell_id: number }[] } | null;
    };

  it('offers the two answers and takes one', async () => {
    const handle = api(sanctioned());
    expect((await radio(handle)).sanction).toMatchObject({
      fee,
      sols: lock_sols_chosen,
      advisors: [{ personell_id: ENGINEER }],
    });
    expect((await handle.handle('GET', '/shell', null)).body).toMatchObject({ sanction_open: true });
    const res = await handle.handle('POST', '/nexus/sanction', { choice: 'advisor', personell_id: ENGINEER });
    expect(res.status).toBe(200);
    expect((await radio(handle)).sanction).toBeNull();
    expect((await handle.handle('GET', '/shell', null)).body).toMatchObject({ sanction_open: false });
  });
});

describe('the bot', () => {
  it('answers within its Sol', async () => {
    const bot = await BotSession.boot(7, namedProfile('default', 'cantina', 'utility'));
    bot.state.sanction = { tick: bot.state.tick, personellId: null };
    await bot.persist();
    await playSol(bot, rules(bot.profile));
    expect(bot.log.filter((e) => e.rule === 'answer_sanction').map((e) => e.ok)).toEqual([true]);
  });

  it('pays when it can, otherwise gives up its least experienced advisor', async () => {
    const bot = await BotSession.boot(7, namedProfile('default', 'cantina', 'utility'));
    hire(bot.state, ENGINEER, 2);
    hire(bot.state, config.advisors.scientist.id, 1);
    bot.state.resources.credits = fee;
    expect(sanctionAnswer(bot)).toEqual({ choice: 'fee' });
    bot.state.resources.credits = fee - 1;
    expect(sanctionAnswer(bot)).toEqual({ choice: 'advisor', personell_id: config.advisors.scientist.id });
  });
});
