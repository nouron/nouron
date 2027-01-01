// What the three cards of the command center need to know (owner 2027-01-01).
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import de from '../src/data/lang/de.json' with { type: 'json' };
import en from '../src/data/lang/en.json' with { type: 'json' };
import { UPLINK_STATION } from '../src/rules/ids.ts';
import { newRun } from '../src/rules/newRun.ts';
import { phaseProgress, taskLabel } from '../src/rules/solReport.ts';
import { foodNeed } from '../src/rules/tick.ts';
import type { GameState } from '../src/state.ts';
import { build, openTask } from './stateHelpers.ts';

interface Page {
  foodOutlook: { status: string; sols_left: number | null };
  nexusImport: { delivery_sols: number };
}

async function page(state: GameState): Promise<Page> {
  const run = { id: 1, state, name: '', startedAt: 'x', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
  const api = createLocalApi(
    {
      store: memorySessionStore(JSON.stringify({ run, profile: emptyProfile() })),
      texts: {},
      translate: (key: string) => key,
      newSeed: () => 1,
      today: () => 'today',
    },
    routes,
  );
  return (await api.handle('GET', '/command-center', null)).body as Page;
}

describe('the command center', () => {
  it.each([
    ['de', de],
    ['en', en],
  ])('splits every task into a name and what to do (%s)', (_locale, lang) => {
    const texts: Record<string, string> = lang.run;
    const t = (key: string) => texts[key.replace('run.', '')] ?? key;
    for (const key of Object.keys(config.game.run.tasks)) {
      const state = newRun(7n);
      openTask(state, key, 1);
      state.run.phase = 2;
      const progress = phaseProgress(state, t);
      const task = progress.objectives?.[0];
      expect(task?.name, key).toMatch(/^[^:]{4,40}$/);
      expect(task?.text, key).toMatch(/^[\p{Lu}:]/u);
      expect(`${task?.name ?? ''}: ${task?.text ?? ''}`.toLowerCase()).toBe(taskLabel(key, 1, t).toLowerCase());
    }
  });

  it('warns about supply only when the stock runs out soon', async () => {
    const state = newRun(7n);
    state.buildings = state.buildings.filter((b) => b.buildingId !== 41);
    const need = foodNeed(state);
    expect(need).toBeGreaterThan(0);
    const sols = config.game.onboarding.hint_food_sols;
    state.resources.organics = need * (sols + 1);
    expect((await page(state)).foodOutlook.status).toBe('ok');
    state.resources.organics = need * sols;
    expect((await page(state)).foodOutlook).toMatchObject({ status: 'draining', sols_left: sols });
    state.resources.organics = 0;
    expect((await page(state)).foodOutlook.status).toBe('short');
  });

  it('says how long an order from the Nexus takes', async () => {
    const state = newRun(7n);
    const ticks = config.game.economy.delayed_import_delivery_ticks;
    build(state, UPLINK_STATION, 2);
    expect((await page(state)).nexusImport.delivery_sols).toBe(ticks[2]);
  });
});
