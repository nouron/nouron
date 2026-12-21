// Unspent action points (idle AP) and milestone Sols per opening from bot reports
// (npm run idle -- --dir=<reports> [--profile=default] [--engine=utility] [--from=12] [--to=45] [--threshold=2] [--json]).
// Idle AP of a Sol = sols[].ap.unspent, counted only when >= --threshold (small leftovers are normal).
// idle_share = idle AP / sols[].ap.inflow over the Sols [from, to]. Milestones (first Sol with a Sciencelab Lv1+,
// CC Lv3/4/5) look at the whole run; `never` counts runs that did not reach them. Everything is MEASURED.
import { readdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    dir: { type: 'string', default: '../storage/logs/playtest' },
    profile: { type: 'string' },
    engine: { type: 'string', default: 'utility' },
    from: { type: 'string', default: '12' },
    to: { type: 'string', default: '45' },
    threshold: { type: 'string', default: '2' },
    json: { type: 'boolean', default: false },
  },
});
const [from, to, threshold] = [Number(values.from), Number(values.to), Number(values.threshold)];

interface SolRow {
  sol: number;
  cc_level?: number;
  ap?: { inflow?: number; unspent?: number };
  buildings?: Record<string, { level?: number }>;
}
interface Report {
  engine?: string;
  profile?: string;
  opening: string;
  sols?: SolRow[];
}

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
function median(v: number[]): number | null {
  if (v.length === 0) return null;
  const s = [...v].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? (s[mid] ?? null) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}
const firstSol = (sols: SolRow[], reached: (s: SolRow) => boolean) => sols.find(reached)?.sol ?? null;

interface Run {
  idle: number;
  idleSols: number;
  inflow: number;
  sciencelab: number | null;
  cc3: number | null;
  cc4: number | null;
  cc5: number | null;
}
const by: Record<string, Run[]> = {};
const dir = values.dir.replace(/\/$/, '');
for (const name of readdirSync(dir).sort()) {
  if (!name.endsWith('.json')) continue;
  const j = JSON.parse(readFileSync(`${dir}/${name}`, 'utf8')) as Report;
  if (j.engine !== values.engine || (values.profile !== undefined && j.profile !== values.profile)) continue;
  const sols = j.sols ?? [];
  let [idle, idleSols, inflow] = [0, 0, 0];
  for (const s of sols) {
    if (s.sol < from || s.sol > to) continue;
    inflow += s.ap?.inflow ?? 0;
    const unspent = s.ap?.unspent ?? 0;
    if (unspent >= threshold) {
      idle += unspent;
      idleSols++;
    }
  }
  (by[j.opening] ??= []).push({
    idle,
    idleSols,
    inflow,
    // Building keys read "<id>:<instance>"; 31 is the Sciencelab.
    sciencelab: firstSol(sols, (s) =>
      Object.entries(s.buildings ?? {}).some(([key, b]) => key.startsWith('31:') && (b.level ?? 0) >= 1),
    ),
    cc3: firstSol(sols, (s) => (s.cc_level ?? 0) >= 3),
    cc4: firstSol(sols, (s) => (s.cc_level ?? 0) >= 4),
    cc5: firstSol(sols, (s) => (s.cc_level ?? 0) >= 5),
  });
}

type Milestone = 'sciencelab' | 'cc3' | 'cc4' | 'cc5';
const milestone = (runs: Run[], k: Milestone) => ({
  median: median(runs.flatMap((r) => (r[k] === null ? [] : [r[k]]))),
  never: runs.filter((r) => r[k] === null).length,
});

const result = Object.keys(by)
  .sort()
  .map((opening) => {
    const runs = by[opening] ?? [];
    const inflow = sum(runs.map((r) => r.inflow));
    return [
      opening,
      {
        runs: runs.length,
        idle_share: inflow > 0 ? sum(runs.map((r) => r.idle)) / inflow : 0,
        idle_ap_median: median(runs.map((r) => r.idle)),
        idle_sols_median: median(runs.map((r) => r.idleSols)),
        sciencelab_first_sol: milestone(runs, 'sciencelab'),
        cc3_first_sol: milestone(runs, 'cc3'),
        cc4_first_sol: milestone(runs, 'cc4'),
        cc5_first_sol: milestone(runs, 'cc5'),
      },
    ] as const;
  });

if (values.json) {
  console.log(JSON.stringify(Object.fromEntries(result), null, 2));
} else {
  const profile = values.profile === undefined ? '' : `, profile ${values.profile}`;
  console.log(`Idle AP, Sol ${from}-${to}, threshold ${threshold} (engine ${values.engine}${profile})`);
  const row = (cells: string[]) =>
    `${cells[0]?.padEnd(8)} ${cells[1]?.padStart(4)} ${cells[2]?.padStart(8)} ${cells[3]?.padStart(9)} ${cells[4]?.padStart(9)}  ${cells
      .slice(5)
      .map((c) => c.padEnd(12))
      .join(' ')}`;
  console.log(row(['opening', 'runs', 'idle %', 'idleAP/r', 'idleSol/r', 'Lab Lv1', 'CC3', 'CC4', 'CC5']));
  const fmt = (m: { median: number | null; never: number }) =>
    (m.median === null ? '-' : String(Math.round(m.median * 10) / 10)) + (m.never > 0 ? ` (n/a ${m.never})` : '');
  for (const [op, r] of result) {
    console.log(
      row([
        op,
        String(r.runs),
        `${(r.idle_share * 100).toFixed(1)}%`,
        String(r.idle_ap_median ?? ''),
        String(r.idle_sols_median ?? ''),
        fmt(r.sciencelab_first_sol),
        fmt(r.cc3_first_sol),
        fmt(r.cc4_first_sol),
        fmt(r.cc5_first_sol),
      ]),
    );
  }
}
