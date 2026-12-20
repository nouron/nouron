import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { actionKey } from '../bot/compare.ts';
import { rules } from '../bot/legacy.ts';
import { play } from '../bot/loop.ts';
import { namedProfile, type Engine, type Opening } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';
import { utilityRules } from '../bot/utility.ts';

// Recorded from the PHP bot (game:playtest). After an intended change of rules or config, record anew with
// UPDATE_BOT_LOGS=1 npx vitest run test/bot.test.ts
interface Run {
  seed: number;
  profile: string;
  opening: Opening;
  engine: Engine;
  until: number;
  actions: string[];
}
const file = new URL('./golden/bot-logs.json', import.meta.url);
const golden = JSON.parse(readFileSync(file, 'utf8')) as Run[];
const update = process.env['UPDATE_BOT_LOGS'] === '1';

for (const run of golden) {
  test(`${run.engine} bot, ${run.profile}/${run.opening} seed ${String(run.seed)}`, async () => {
    const profile = namedProfile(run.profile, run.opening, run.engine);
    const bot = await BotSession.boot(run.seed, profile);
    await play(bot, profile.engine === 'utility' ? utilityRules(bot) : rules(profile), run.until);
    const actions = bot.log.filter((e) => e.sol < run.until).map(actionKey);
    if (update) {
      run.actions = actions;
      writeFileSync(file, JSON.stringify(golden, null, 1) + '\n');
    }
    expect(actions).toEqual(run.actions);
  });
}
