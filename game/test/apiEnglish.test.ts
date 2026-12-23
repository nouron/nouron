// The English game must not show German: texts belong in the language files, not in the code.
import { describe, expect, it } from 'vitest';
import { scenario, SCENARIOS } from '../bot/scenario.ts';
import { createLocalApi } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession } from '../src/api/session.ts';
import type { GameEvent } from '../src/events.ts';
import en from '../src/data/lang/en.json' with { type: 'json' };

const GERMAN =
  /[äöüÄÖÜß]|\b(Stufe|platziert|investiert|repariert|Zustand|gesunken|eingestellt|Kosten|gegen|getauscht|erhalten|Kauf|erfolgreich|Berater|Risiko|Ertrag|Missionen|Erkundung|Handelspreis|Chance je)\b/;
const ROUTES = [
  '/shell',
  '/colony',
  '/advisors',
  '/techtree',
  '/command-center',
  '/hangar',
  '/nexus-db',
  '/cantina',
  '/comm-log',
  '/codex',
  '/lobby',
];

function strings(value: unknown, path: string, out: string[]): string[] {
  if (typeof value === 'string') {
    if (GERMAN.test(value)) out.push(`${path}: ${value}`);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) strings(child, `${path}.${key}`, out);
  }
  return out;
}

const event = (tick: number, name: string, params: Record<string, unknown>) =>
  ({
    tick,
    area: name.slice(0, name.indexOf('.')),
    event: name,
    params,
  }) as unknown as GameEvent;

async function load(name: (typeof SCENARIOS)[number]) {
  const session = parseSession(await scenario(name));
  if (!session.run) throw new Error('no run');
  const { state } = session.run;
  const tick = state.tick;
  state.events.push(
    event(tick, 'colony.building_placed', { building_id: 27 }),
    event(tick, 'colony.building_invested', { building_id: 28, ap_spend: 1, level_up: true, new_level: 2 }),
    event(tick, 'colony.building_invested', { building_id: 41, ap_spend: 1 }),
    event(tick, 'colony.building_repaired', { building_id: 27, status_points: 10, max_status_points: 20 }),
    event(tick, 'techtree.level_down', { tech_id: 28, new_level: 1 }),
    event(tick, 'techtree.advisor_hired', { advisor_type: 'engineer', credits_cost: 100 }),
    event(tick, 'techtree.advisor_hired', { advisor_type: 'engineer', credits_cost: 0 }),
    event(tick, 'trade.bar_accepted', { give_amount: 1, give_resource_id: 3, get_amount: 2, get_resource_id: 4 }),
    event(tick, 'colony.passive_credits', { total: 10 }),
    event(tick, 'colony.stipend_purchased', { tier: 'small', cost: 100 }),
  );
  state.merchant.visits.push({
    tickStart: tick,
    tickEnd: tick + 3,
    visited: false,
    items: ['ap_flex', 'ap_targeted', 'information', 'repair_kit', 'trust_boost'].map((type) => ({
      type,
      cost: 100,
      sold: false,
    })),
  });
  const api = createLocalApi(
    { store: memorySessionStore(JSON.stringify(session)), texts: en, newSeed: () => 1, today: () => 't' },
    routes,
  );
  return api;
}

describe('English game', () => {
  it.each(SCENARIOS)('%s: no German in any screen', async (name) => {
    const api = await load(name);
    const found: string[] = [];
    for (const route of ROUTES) strings((await api.handle('GET', route)).body, route, found);
    expect([...new Set(found)].slice(0, 30)).toEqual([]);
  });

  it('names every merchant ware', async () => {
    const api = await load('phase2');
    const { merchantItems } = (await api.handle('GET', '/cantina')).body as { merchantItems: { label?: string }[] };
    expect(merchantItems.length).toBeGreaterThan(0);
    for (const item of merchantItems) expect(item.label).toMatch(/^(?!colony\.)\S/);
  });
});
