// What the header says about the next Sol must be what that Sol brings.
import { describe, expect, it } from 'vitest';
import { scenario } from '../bot/scenario.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession, type Session } from '../src/api/session.ts';
import { HARVESTER, SCIENCELAB } from '../src/rules/ids.ts';
import type { GameState } from '../src/state.ts';

interface Shell {
  trust: { total: number; next_total?: number };
  resource_flow: { regolith: { net: number } };
}

async function load(name: string, change: (state: GameState) => void = () => {}) {
  const session: Session = parseSession(await scenario(name));
  if (!session.run) throw new Error('no run');
  const { state } = session.run;
  // The number is only shown with a science lab.
  const [first] = state.buildings;
  if (!first) throw new Error('no building');
  state.buildings.push({ ...first, buildingId: SCIENCELAB, instanceId: 1, level: 1, tileX: 9, tileY: 9 });
  change(state);
  const store = memorySessionStore(JSON.stringify(session));
  const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 't' }, routes);
  const shell = async () => (await api.handle('GET', '/shell')).body as Shell;
  const now = async () => {
    const { run } = parseSession(await store.load());
    if (!run) throw new Error('no run');
    return run.state;
  };
  return { api, shell, now };
}

const preview = (s: Shell) => s.trust.next_total ?? s.trust.total;

describe('trust preview', () => {
  it.each(['phase2', 'near-fail-trust'])('%s: matches the next Sol', async (name) => {
    const { api, shell, now } = await load(name);
    const shown = preview(await shell());
    await api.handle('POST', '/sol/next');
    expect((await now()).resources.trust).toBe(shown);
  });

  it('counts a stipend that only acts from the next Sol on', async () => {
    const { api, shell, now } = await load('phase2', (s) => (s.resources.credits = 100000));
    expect((await api.handle('POST', '/colony/stipend', { tier: 'large' })).status).toBe(200);
    const shown = preview(await shell());
    await api.handle('POST', '/sol/next');
    expect((await now()).resources.trust).toBe(shown);
  });
});

describe('regolith preview', () => {
  const harvester = (s: GameState) => {
    const found = s.buildings.find((b) => b.buildingId === HARVESTER && b.level > 0);
    if (!found) throw new Error('no Harvester');
    return found;
  };

  it.each([
    ['moved in this Sol', (s: GameState) => (harvester(s).pendingUntilTick = s.tick)],
    ['on the last Sol of an outage', (s: GameState) => (harvester(s).outageUntilTick = s.tick)],
  ])('a Harvester %s delivers on the next Sol', async (_, change) => {
    const { api, shell, now } = await load('phase2', change);
    const shown = (await shell()).resource_flow.regolith.net;
    const mined = (s: GameState) => {
      const h = harvester(s);
      return s.tiles.find((t) => t.q === h.tileX && t.r === h.tileY)?.resourceAmount ?? 0;
    };
    const before = mined(await now());
    await api.handle('POST', '/sol/next');
    expect(shown).toBeGreaterThan(0);
    expect(before - mined(await now())).toBe(shown);
  });
});
