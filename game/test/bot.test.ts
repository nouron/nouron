import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { actionKey, differences } from '../bot/compare.ts';
import { RunReport } from '../bot/report.ts';
import { rules } from '../bot/legacy.ts';
import { play } from '../bot/loop.ts';
import { namedProfile, type Engine, type Opening } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';
import { utilityRules } from '../bot/utility.ts';
import { record } from '../src/events.ts';
import { HARVESTER } from '../src/rules/ids.ts';

// Recorded action sequences of the bot. After an intended change of rules or config, record anew with
// UPDATE_BOT_LOGS=1 npx vitest run test/bot.test.ts
interface Run {
  seed: number;
  profile: string;
  opening: Opening;
  engine: Engine;
  until: number;
  actions: string[];
}
const file = new URL('./snapshots/bot/bot-logs.json', import.meta.url);
const recorded = JSON.parse(readFileSync(file, 'utf8')) as Run[];
const update = process.env['UPDATE_BOT_LOGS'] === '1';
// The balance figures of two of these runs, as the report counts them.
const figuresFile = new URL('./snapshots/bot/bot-figures.json', import.meta.url);
const figures = JSON.parse(readFileSync(figuresFile, 'utf8')) as Partial<
  Record<string, { sols: unknown[]; ledger: unknown[] }>
>;

for (const run of recorded) {
  test(`${run.engine} bot, ${run.profile}/${run.opening} seed ${String(run.seed)}`, async () => {
    const profile = namedProfile(run.profile, run.opening, run.engine);
    const bot = await BotSession.boot(run.seed, profile);
    const report = new RunReport();
    const engine = profile.engine === 'utility' ? utilityRules(bot) : rules(profile);
    await play(bot, engine, run.until, (b) => {
      report.snapshot(b);
    });
    const actions = bot.log.filter((e) => e.sol < run.until).map(actionKey);
    if (update) {
      run.actions = actions;
      writeFileSync(file, JSON.stringify(recorded, null, 1) + '\n');
    }
    expect(actions).toEqual(run.actions);

    const { sols, regolith_ledger: ledger } = report.build(bot, run.until);
    // Every Regolith booking has a tag, or the balance does not add up.
    expect(ledger.per_sol.filter((row) => row.unattributed !== 0)).toEqual([]);
    const key = `${run.profile}/${run.opening}/${String(run.seed)}`;
    const expected = figures[key];
    if (!expected) return;
    const got = { sols: sols.slice(0, expected.sols.length), ledger: ledger.per_sol.slice(0, expected.ledger.length) };
    if (update) {
      figures[key] = got;
      writeFileSync(figuresFile, JSON.stringify(figures) + '\n');
    }
    expect(differences(expected, got)).toEqual([]);
  });
}

test('the report counts how often buildings break and how many Sols they stay broken', async () => {
  const bot = await BotSession.boot(1, namedProfile('default', 'labor', 'utility'));
  const report = new RunReport();
  const harvester = bot.state.buildings.find((b) => b.buildingId === HARVESTER);
  if (!harvester) throw new Error('no harvester');
  harvester.statusPoints = 0;
  record(bot.state, 'colony.building_broken', { building_id: HARVESTER, instance_id: 1 });
  report.snapshot(bot);
  report.snapshot(bot);
  expect(report.build(bot).broken).toEqual({ times: { [HARVESTER]: 1 }, sols: { [HARVESTER]: 2 } });
});
