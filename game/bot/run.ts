// Lets the bot play: npm run bot -- --seeds=1,2 --openings=labor,hangar --profiles=default,focus
//   --engine=utility [--until-sol=N] [--out=dir] [--jobs=N]
// --compare=report.json[,...] replays PHP reports and shows where actions or figures differ.
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { parseArgs, promisify } from 'node:util';
import { actionKey, differences, firstDifference, REPORT_KEYS } from './compare.ts';
import { rules } from './legacy.ts';
import { play } from './loop.ts';
import { RunReport } from './report.ts';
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
    jobs: { type: 'string', default: String(Math.min(12, availableParallelism())) },
  },
});
const fixedUntil = values['until-sol'] ? Number(values['until-sol']) : undefined;
let until = fixedUntil;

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

interface Reference {
  seed: number;
  profile: string;
  opening: Opening;
  engine: Engine;
  truncated_at_sol?: number;
  log: LogEntry[];
}

if (values.compare) {
  for (const file of values.compare.split(',')) {
    const reference = JSON.parse(readFileSync(file, 'utf8')) as Reference & Record<string, unknown>;
    const profile = namedProfile(reference.profile.split('.')[0] ?? '', reference.opening, reference.engine);
    until = fixedUntil ?? reference.truncated_at_sol;
    const { bot, data } = await run(reference.seed, profile);
    const expected = reference.log.filter((e) => until === undefined || e.sol <= until).map(actionKey);
    const got = bot.log.map(actionKey);
    const at = firstDifference(expected, got);
    const figures = REPORT_KEYS.flatMap((key) =>
      differences(reference[key], (data as Record<string, unknown>)[key], key, 4),
    );
    if (at === null && figures.length === 0) console.log(`identical: ${expected.length} actions and all figures`);
    else {
      console.log(`${file} differs`);
      if (at !== null) {
        console.log(`action ${at} of ${expected.length}`);
        console.log('php', expected.slice(Math.max(0, at - 3), at + 3));
        console.log('ts ', got.slice(Math.max(0, at - 3), at + 3));
      }
      for (const line of figures.slice(0, 12)) console.log(line);
      process.exitCode = 1;
    }
  }
} else {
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
