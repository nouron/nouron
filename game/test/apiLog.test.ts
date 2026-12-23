import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createLocalApi } from '../src/api/index.ts';
import type { Texts } from '../src/api/i18n.ts';
import { logRoutes } from '../src/api/log.ts';
import { emptyProfile, memorySessionStore } from '../src/api/session.ts';
import { newRun } from '../src/rules/newRun.ts';

// The parity tests ignore `id` (a database column); the pages key their lists by it, so it must be there and unique.
describe('comm log entries', () => {
  it.each(['log', 'nexus'])('carry a unique id (%s tab)', async (tab) => {
    const state = newRun(1n);
    const event = { tick: 1, params: {} };
    state.events.push(
      { ...event, area: 'colony', event: 'colony.tile_explored' },
      { ...event, area: 'colony', event: 'colony.renamed' },
      { ...event, area: 'nexus', event: 'run.nexus_warning_sol30' },
      { ...event, area: 'nexus', event: 'run.phase1_complete' },
    );
    const run = { id: 1, state, name: 'T', startedAt: '', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
    const store = memorySessionStore(JSON.stringify({ run, profile: emptyProfile() }));
    const api = createLocalApi({ store, texts: {}, newSeed: () => 1, today: () => '' }, logRoutes);
    const { entries } = (await api.handle('GET', `/comm-log?tab=${tab}`)).body as { entries: { id?: number }[] };
    expect(entries.length).toBeGreaterThan(1);
    expect(entries.every((e) => typeof e.id === 'number')).toBe(true);
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
  });
});

// Every event the rules write must read as a sentence, never as its raw name (`trade.bar_encounter_wager`).
it.each(['de', 'en'])('every event of the rules has a log text (%s)', async (locale) => {
  const file = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const rules = readdirSync(new URL('../src/rules/', import.meta.url)).map((f) => file(`../src/rules/${f}`));
  const quoted = /'((?:colony|trade|hangar|merchant|encounter|knowledge|techtree)\.[a-z_]+)'/g;
  const names = new Set([...rules.join('\n').matchAll(quoted)].map((m) => m[1] ?? ''));
  for (const type of ['wager', 'auction', 'contract']) names.add(`trade.bar_encounter_${type}`);
  const events = [...names].filter((n) => !/^colony\.(sol_report|onboarding)_/.test(n));
  expect(events).toContain('colony.nexus_delivery');

  const texts = JSON.parse(file(`../src/data/lang/${locale}.json`)) as Texts;
  const state = newRun(1n);
  for (const event of events) {
    state.events.push({ tick: 1, area: 'colony', event, params: { building_id: 25, tech_id: 25, mission_key: 'x' } });
  }
  const run = { id: 1, state, name: 'T', startedAt: '', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
  const store = memorySessionStore(JSON.stringify({ run, profile: emptyProfile() }));
  const api = createLocalApi({ store, texts, newSeed: () => 1, today: () => '' }, logRoutes);
  const { entries } = (await api.handle('GET', '/comm-log')).body as {
    entries: { event: string; text: string; segments: unknown[] }[];
  };
  expect(entries.filter((e) => e.segments.length === 0 && e.text === e.event).map((e) => e.event)).toEqual([]);
});

describe('comm log lines', () => {
  async function log(
    tab: string,
    locale: string,
    events: { event: string; params?: Record<string, unknown> }[],
    lab = false,
  ) {
    const file = readFileSync(new URL(`../src/data/lang/${locale}.json`, import.meta.url), 'utf8');
    const state = newRun(1n);
    state.events = events.map((e) => ({ tick: 1, area: 'colony', params: {}, ...e }));
    const site = state.buildings[0];
    if (lab && site) state.buildings.push({ ...site, buildingId: 31, instanceId: 1, level: 1 });
    const run = { id: 1, state, name: 'T', startedAt: '', endedAt: null, lastSolDeltas: null, nexusReadUpTo: 0 };
    const store = memorySessionStore(JSON.stringify({ run, profile: emptyProfile() }));
    const api = createLocalApi(
      { store, texts: JSON.parse(file) as Texts, newSeed: () => 1, today: () => '' },
      logRoutes,
    );
    const { entries } = (await api.handle('GET', `/comm-log?tab=${tab}`)).body as {
      entries: { segments: { value: string | number }[]; badge_class: string }[];
    };
    return entries;
  }
  const line = (e?: { segments: { value: string | number }[] }) => e?.segments.map((s) => s.value).join('');
  const invest = (ap_spend: number, level_up: boolean, new_level: number) => ({
    event: 'colony.building_invested',
    params: { building_id: 28, instance_id: 1, ap_spend, level_up, new_level },
  });

  it('keeps the reached level when more AP follow in the same Sol', async () => {
    const entries = await log('log', 'de', [invest(2, false, 1), invest(3, true, 2), invest(1, false, 2)]);
    expect(entries).toHaveLength(1);
    expect(line(entries[0])).toContain('6 in Wohnhabitat investiert. Stufe 2 erreicht.');
  });

  const trip = (rewards: Record<string, number>) => [
    { event: 'hangar.mission_completed', params: { mission_key: 'mission_recon_flight', rewards } },
  ];

  it('names charted sectors and the find', async () => {
    expect(line((await log('log', 'de', trip({ reveal_tiles: 2 })))[0])).toBe(
      'Erkundungsflug abgeschlossen: 2 Sektoren kartiert.',
    );
    expect(line((await log('log', 'de', trip({ reveal_tiles: 1 })))[0])).toBe(
      'Erkundungsflug abgeschlossen: 1 Sektor kartiert.',
    );
    const dug = await log('log', 'de', [{ event: 'colony.tile_salvaged', params: { completed: true, rg: 60 } }]);
    expect(line(dug[0])).toBe('Fund vollständig geborgen: 60.');
  });

  it('gives the number of trust only with the laboratory', async () => {
    const rewards = { credits: 180, trust: 1 };
    expect(line((await log('log', 'de', trip(rewards)))[0])).toBe('Erkundungsflug abgeschlossen: 180, Vertrauen.');
    expect(line((await log('log', 'de', trip(rewards), true))[0])).toBe(
      'Erkundungsflug abgeschlossen: 180, Vertrauen +1.',
    );
  });

  it('joins neighbouring deep scans of one Sol', async () => {
    const scan = { event: 'colony.tile_deep_scanned' };
    expect(await log('log', 'de', [scan, scan, scan])).toHaveLength(1);
  });

  it('shows costs without a second minus', async () => {
    const [stipend, hired] = await log('log', 'de', [
      { event: 'techtree.advisor_hired', params: { advisor_type: 'advisor_engineer', credits_cost: 500 } },
      { event: 'colony.stipend_purchased', params: { tier: 'small', cost: 100 } },
    ]);
    expect([line(stipend), line(hired)].join()).not.toMatch(/-\d/);
  });

  it('names the mission and what it brought home', async () => {
    const mission_key = 'mission_courier_run';
    const entries = await log('log', 'de', [
      { event: 'hangar.mission_completed', params: { mission_key, rewards: { credits: 180, regolith: 20 } } },
      { event: 'hangar.mission_completed', params: { mission_key, rewards: {} } },
      { event: 'hangar.mission_failed', params: { mission_key } },
      { event: 'hangar.mission_failed', params: { mission_key: 'mission_find_salvage', find_missing: true } },
      { event: 'hangar.mission_aborted', params: { mission_key } },
      { event: 'hangar.mission_completed', params: { mission_key: 'mission_gone', rewards: {} } },
    ]);
    expect(entries.map(line).reverse()).toEqual([
      'Botenflug abgeschlossen: 180, 20.',
      'Botenflug abgeschlossen.',
      'Botenflug fehlgeschlagen.',
      expect.stringMatching(/^Bergungsflug ohne Ertrag .*\.$/),
      'Botenflug abgebrochen: Das Schiff kehrte flugunfähig zurück.',
      '', // left the catalog: the general text stands in
    ]);
  });

  it.each(['de', 'en'])('colours the Nexus badges by event, not by their wording (%s)', async (locale) => {
    const entries = await log('nexus', locale, [
      { event: 'run.nexus_notice_sol50' },
      { event: 'run.nexus_phase1_warning' },
      { event: 'run.nexus_trust_critical' },
      { event: 'run.nexus_sanction_fee' },
      { event: 'run.run_failed_time' },
      { event: 'run.run_completed' },
    ]);
    expect(entries.map((e) => e.badge_class.replace('comm-nexus-badge--', '')).reverse()).toEqual([
      'neutral',
      'warning',
      'critical',
      'danger',
      'danger',
      'success',
    ]);
  });
});
