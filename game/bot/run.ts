// Lets the bot play: node --experimental-strip-types bot/run.ts --seeds=1,2 --openings=labor,hangar
//   --profiles=default,focus --engine=utility [--until-sol=N] [--out=dir]
// --compare=report.json replays one PHP report and shows the first differing action.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { actionKey, firstDifference } from './compare.ts';
import { rules } from './legacy.ts';
import { play } from './loop.ts';
import { namedProfile, type Engine, type Opening, type Profile } from './profile.ts';
import { BotSession, type LogEntry } from './session.ts';
import { utilityRules } from './utility.ts';

const { values } = parseArgs({
  options: {
    seeds: { type: 'string', default: '1' },
    profiles: { type: 'string', default: 'default' },
    openings: { type: 'string', default: 'auto' },
    engine: { type: 'string', default: 'legacy' },
    'until-sol': { type: 'string' },
    compare: { type: 'string' },
    out: { type: 'string' },
  },
});
const until = values['until-sol'] ? Number(values['until-sol']) : undefined;

async function run(seed: number, profile: Profile): Promise<BotSession> {
  const bot = await BotSession.boot(seed, profile);
  await play(bot, profile.engine === 'utility' ? utilityRules(bot) : rules(profile), until);
  return bot;
}

function result(bot: BotSession) {
  const { run: state } = bot.state;
  return {
    status: state.status,
    fail_reason: state.failReason,
    sol: bot.sol,
    phase2_start_sol: state.phase2StartTick,
    objectives: state.objectives.map((o) => ({ key: o.taskKey, done: o.completedAt !== null })),
    score: state.score,
  };
}

if (values.compare) {
  const report = JSON.parse(readFileSync(values.compare, 'utf8')) as {
    seed: number;
    profile: string;
    opening: Opening;
    engine: Engine;
    log: LogEntry[];
  };
  const profile = namedProfile(report.profile.split('.')[0] ?? '', report.opening, report.engine);
  const bot = await run(report.seed, profile);
  const expected = report.log.filter((e) => until === undefined || e.sol <= until).map(actionKey);
  const got = bot.log.map(actionKey);
  const at = firstDifference(expected, got);
  if (at === null) console.log(`identical: ${expected.length} actions`);
  else {
    console.log(`differs at action ${at} of ${expected.length}`);
    console.log('php', expected.slice(Math.max(0, at - 3), at + 3));
    console.log('ts ', got.slice(Math.max(0, at - 3), at + 3));
    process.exitCode = 1;
  }
} else {
  for (const name of values.profiles.split(',')) {
    for (const opening of values.openings.split(',') as Opening[]) {
      for (const seed of values.seeds.split(',').map(Number)) {
        const bot = await run(seed, namedProfile(name, opening, values.engine as Engine));
        const summary = result(bot);
        const done = summary.objectives.filter((o) => o.done).length;
        console.log(
          `${name}/${opening} seed ${seed}: ${summary.status} ${summary.fail_reason ?? ''} sol ${summary.sol}, ` +
            `phase 2 ${String(summary.phase2_start_sol ?? '-')}, objectives ${done}/${summary.objectives.length}, score ${String(summary.score ?? 0)}`,
        );
        if (values.out) {
          mkdirSync(values.out, { recursive: true });
          const report = { seed, profile: name, opening, engine: values.engine, ...summary, log: bot.log };
          writeFileSync(`${values.out}/${name}-${opening}-${seed}.json`, JSON.stringify(report));
        }
      }
    }
  }
}
