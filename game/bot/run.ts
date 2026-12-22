// Lets the bot play: npm run bot -- --seeds=1,2 --openings=labor,hangar --profiles=default,focus
//   --engine=utility [--until-sol=N] [--out=dir] [--jobs=N]
import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { parseArgs, promisify } from 'node:util';
import { rules } from './legacy.ts';
import { play } from './loop.ts';
import { RunReport } from './report.ts';
import { namedProfile, type Engine, type Opening, type Profile } from './profile.ts';
import { BotSession } from './session.ts';
import { utilityRules } from './utility.ts';

const { values } = parseArgs({
  options: {
    seeds: { type: 'string', default: '1' },
    profiles: { type: 'string', default: 'default' },
    openings: { type: 'string', default: 'auto' },
    engine: { type: 'string', default: 'legacy' },
    'until-sol': { type: 'string' },
    out: { type: 'string' },
    jobs: { type: 'string', default: String(Math.min(12, availableParallelism())) },
  },
});
const until = values['until-sol'] ? Number(values['until-sol']) : undefined;

async function run(seed: number, profile: Profile) {
  const bot = await BotSession.boot(seed, profile);
  const report = new RunReport();
  const engine = profile.engine === 'utility' ? utilityRules(bot) : rules(profile);
  await play(bot, engine, until, (b) => {
    report.snapshot(b);
  });
  const truncated = until !== undefined && bot.active ? until : undefined;
  return { bot, data: report.build(bot, truncated) };
}

{
  const cells = values.profiles
    .split(',')
    .flatMap((name) =>
      values.openings
        .split(',')
        .flatMap((opening) =>
          values.seeds.split(',').map((seed) => ({ name, opening: opening as Opening, seed: Number(seed) })),
        ),
    );
  if (cells.length > 1 && Number(values.jobs) > 1) await inParallel(cells, Number(values.jobs));
  else for (const cell of cells) await single(cell);
}

interface Cell {
  name: string;
  opening: Opening;
  seed: number;
}

async function single({ name, opening, seed }: Cell): Promise<void> {
  const engine = values.engine as Engine;
  const { data } = await run(seed, namedProfile(name, opening, engine));
  const done = data.objectives.filter((o) => o.completed_at !== null).length;
  const { status, fail_reason: reason, sols, score } = data.outcome;
  console.log(
    `${name}/${opening} seed ${seed}: ${status} ${reason ?? ''} sol ${sols}, ` +
      `phase 2 ${String(data.phase2_start_sol ?? '-')}, objectives ${done}/${data.objectives.length}, score ${score}`,
  );
  if (!values.out) return;
  mkdirSync(values.out, { recursive: true });
  // PHP's file names and keys: the tools in tools/ pick reports up by them.
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
  const prefix = engine === 'legacy' ? name : `${name}.${engine}`;
  const report = { seed, profile: name, opening, engine, ...data };
  writeFileSync(`${values.out}/${prefix}-${opening}-${seed}-${stamp}.json`, JSON.stringify(report));
}

/** One process per run: a full run is all computing, so this is what makes a batch fast. */
async function inParallel(cells: Cell[], jobs: number): Promise<void> {
  const queue = cells.values();
  const shared = [
    `--engine=${values.engine}`,
    ...(values.out ? [`--out=${values.out}`] : []),
    ...(values['until-sol'] ? [`--until-sol=${values['until-sol']}`] : []),
  ];
  const worker = async () => {
    for (const { name, opening, seed } of queue) {
      const args = [`--profiles=${name}`, `--openings=${opening}`, `--seeds=${String(seed)}`, ...shared];
      try {
        const { stdout } = await promisify(execFile)(process.execPath, [
          ...process.execArgv,
          import.meta.filename,
          ...args,
        ]);
        process.stdout.write(stdout);
      } catch (error) {
        console.error(`${name}/${opening} seed ${String(seed)} failed: ${String(error)}`);
        process.exitCode = 1;
      }
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
}
