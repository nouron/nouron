// Faults the TypeScript core had taken over from the PHP game (ROADMAP, 2026-12-13/14).
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { RuleError } from '../src/action.ts';
import { advisorId, apTotal, capBonus } from '../src/rules/ap.ts';
import { resolveConcern, resolveInformation } from '../src/rules/cantinaActions.ts';
import { successChance } from '../src/rules/hangar.ts';
import { newRun } from '../src/rules/newRun.ts';
import { build, hire } from './stateHelpers.ts';

const refusal = (fn: () => void): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
};

describe('a help without a chosen knowledge', () => {
  it("is refused for Sarka's concern, and costs nothing", () => {
    const state = newRun(7n);
    state.cantina.concerns.push({ slug: 'mechanic', createdTick: 0, expiresTick: state.tick + 2, resolved: false });
    expect(
      refusal(() => {
        resolveConcern(state, 0, null);
      }),
    ).toBe('knowledge_id_required');
    expect(state.apUsed.amount).toBe(0);
    expect(state.cantina.concerns[0]?.resolved).toBe(false);
  });

  it("is refused for Deva's boost, and the encounter stays", () => {
    const state = newRun(7n);
    state.cantina.informations.push({
      slug: 'veteran',
      outcome: 'knowledge_boost',
      createdTick: 0,
      expiresTick: state.tick + 2,
      resolved: false,
    });
    expect(
      refusal(() => {
        resolveInformation(state, 0, null);
      }),
    ).toBe('knowledge_id_required');
    expect(
      refusal(() => {
        resolveInformation(state, 0, 123456);
      }),
    ).toBe('knowledge_id_required');
    expect(state.cantina.informations[0]?.resolved).toBe(false);
    expect(state.cantina.used.veteranKnowledge).toBe(false);
  });
});

describe('the Nexus sanction ends at the Sol named in the lock', () => {
  const sanctioned = () => {
    const state = newRun(7n);
    build(state, 25, 3);
    hire(state, advisorId('engineer'), 2, state.tick + 1);
    return state;
  };

  it('takes the AP and the field cap for that Sol, and gives both back after it', () => {
    const state = sanctioned();
    const locked = apTotal(state);
    expect(capBonus(state, 'engineer')).toBe(0);
    state.tick++;
    expect(apTotal(state)).toBeGreaterThan(locked);
    expect(capBonus(state, 'engineer')).toBeGreaterThan(0);
  });

  it('takes a pilot off the mission chance for that Sol', () => {
    const state = newRun(7n);
    hire(state, advisorId('pilot'), 2, state.tick + 1);
    const locked = successChance(state, { requires: [] }, 'normal');
    state.tick++;
    expect(successChance(state, { requires: [] }, 'normal')).toBeGreaterThan(locked);
  });

  it('is shown on the advisor page for that Sol only', async () => {
    const state = newRun(7n);
    build(state, 25, 3);
    hire(state, advisorId('engineer'), 2, state.tick + 1);
    const session = {
      run: { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 },
      profile: emptyProfile(),
    };
    const api = createLocalApi(
      {
        store: memorySessionStore(JSON.stringify(session)),
        texts: {},
        translate: (k: string) => k,
        newSeed: () => 7,
        today: () => 'today',
      },
      routes,
    );
    const engineer = async () => {
      const { slots } = (await api.handle('GET', '/advisors', null)).body as {
        slots: { key: string; state: string; advisor: { unavailable_until_tick: number } | null }[];
      };
      return slots.find((slot) => slot.key === 'engineer');
    };
    expect((await engineer())?.state).toBe('unavailable');
    expect((await engineer())?.advisor?.unavailable_until_tick).toBe(state.tick + 1);
    await api.handle('POST', '/sol/next', null);
    expect((await engineer())?.state).toBe('active');
  });
});
