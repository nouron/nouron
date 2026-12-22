// The "all colonists are busy" card: only while that is true, and only until the player has read it.
import { describe, expect, it } from 'vitest';
import { scenario } from '../bot/scenario.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';
import { freeSupply } from '../src/rules/economy.ts';

async function load(colonists: (free: number) => number) {
  const session = parseSession(await scenario('phase2'));
  if (!session.run) throw new Error('no run');
  const { state } = session.run;
  state.supplyCapFull = true; // it was full once
  state.resources.supply += colonists(freeSupply(state));
  const store = memorySessionStore(JSON.stringify(session));
  const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => 't' }, routes);
  const card = async () => ((await api.handle('GET', '/colony')).body as { supplyCapFull: boolean }).supplyCapFull;
  return { api, card };
}

describe('supply card', () => {
  it('shows while no colonist is free', async () => {
    const { card } = await load((free) => -free);
    expect(await card()).toBe(true);
  });

  it('goes away once colonists are free again', async () => {
    const { card } = await load((free) => 2 - free);
    expect(await card()).toBe(false);
  });

  it('does not come back after it was read', async () => {
    const { api, card } = await load((free) => -free);
    await api.handle('POST', '/hint/dismiss', { hint_key: 'visit_supply_full' });
    expect(await card()).toBe(false);
  });
});
