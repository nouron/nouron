// Phase-1 budget table from bot reports (npm run budget -- --dir=<reports> [--since=YYYYMMDD_HHMMSS]
//   [--engine=utility] [--profile=NAME] [--min=445] [--json]).
// --since compares against the UTC timestamp in the report file name.
// --min is the Regolith cost of the Phase-1 minimum. Default `auto`: CALCULATED from the current config per
// opening: Agrardom + Uplink + the opening's path building (each erect cost + flat first-level Rg) + CC Lv2.
// Wohnhabitat Lv1 is given at start. Config changes therefore move the buffer; pass --min=N to override.
// Everything else (AP per bot rule, Rg available/out, Phase-1-end Sol) is MEASURED from the reports, counted
// up to and including `phase2_start_sol` (= first Sol of Phase 2).
import { readdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import config from '../src/data/config.ts';

const { values } = parseArgs({
  options: {
    dir: { type: 'string', default: '../storage/logs/playtest' },
    since: { type: 'string' },
    engine: { type: 'string', default: 'utility' },
    profile: { type: 'string' },
    min: { type: 'string', default: 'auto' },
    json: { type: 'boolean', default: false },
  },
});

type Counts = Record<string, number>;
interface Report {
  engine?: string;
  profile?: string;
  opening: string;
  phase2_start_sol?: number;
  log?: { sol?: number; ok?: boolean; rule: string; ap_before?: number; ap_after?: number }[];
  regolith_ledger?: {
    start_stock?: number;
    per_sol?: { sol: number; in: Record<string, number> | number[]; out: Record<string, number> | number[] }[];
  };
}

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const add = (into: Counts, from: Counts | number[]) => {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v;
};
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Regolith of the Phase-1 minimum per opening. */
function minFromConfig(opening: string): number {
  const b: Record<string, { id: number; build_cost?: Record<number, number> } | undefined> = config.buildings;
  const flat = config.game.build.levelup_regolith_flat;
  const place = (key: string) => (b[key]?.build_cost?.[3] ?? 0) + flat;
  const path = ({ labor: 'sciencelab', hangar: 'hangar', cantina: 'bar' } as Record<string, string>)[opening];
  return (
    place('bioFacility') +
    place('uplinkStation') +
    place(path ?? 'sciencelab') +
    2 * config.buildings.commandCenter.cc_upgrade_regolith_per_level
  );
}

function stats(v: number[]) {
  if (v.length === 0) return { min: null, median: null, max: null };
  const s = [...v].sort((a, b) => a - b);
  return { min: s[0], median: s[Math.floor(s.length / 2)], max: s[s.length - 1] };
}

/** Mean per key over all maps, biggest first. */
function meanMap(maps: Counts[]) {
  const total: Counts = {};
  for (const m of maps) add(total, m);
  return Object.fromEntries(
    Object.entries(total)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => [k, round1(v / Math.max(1, maps.length))]),
  );
}

interface Group {
  fails: number;
  p1End: number[];
  ap: Counts[];
  avail: number[];
  out: Counts[];
}
const by: Record<string, Group> = {};
const dir = values.dir.replace(/\/$/, '');
for (const name of readdirSync(dir).sort()) {
  const stamp = /-(\d{8}_\d{6})\.json$/.exec(name)?.[1];
  if (!stamp || (values.since !== undefined && stamp < values.since)) continue;
  const j = JSON.parse(readFileSync(`${dir}/${name}`, 'utf8')) as Report;
  if (j.engine !== values.engine || (values.profile !== undefined && j.profile !== values.profile)) continue;
  const group = (by[j.opening] ??= { fails: 0, p1End: [], ap: [], avail: [], out: [] });
  const p2 = j.phase2_start_sol ?? 0;
  if (p2 === 0) {
    group.fails++;
    continue;
  }
  const ap: Counts = {};
  for (const e of j.log ?? []) {
    if ((e.sol ?? 99) <= p2 && e.ok)
      ap[e.rule] = (ap[e.rule] ?? 0) + Math.max(0, (e.ap_before ?? 0) - (e.ap_after ?? 0));
  }
  let avail = j.regolith_ledger?.start_stock ?? 0;
  const out: Counts = {};
  for (const p of j.regolith_ledger?.per_sol ?? []) {
    if (p.sol > p2) continue;
    avail += sum(Object.values(p.in));
    add(out, p.out);
  }
  group.p1End.push(p2);
  group.ap.push(ap);
  group.avail.push(avail);
  group.out.push(out);
}

const result = Object.entries(by).map(([opening, d]) => {
  const min = values.min === 'auto' ? minFromConfig(opening) : Number(values.min);
  return [
    opening,
    {
      min_rg: min,
      runs: d.p1End.length,
      fails: d.fails,
      p1_end_sol: stats(d.p1End),
      ap_by_rule: meanMap(d.ap),
      ap_total_mean: round1(sum(d.ap.map((a) => sum(Object.values(a)))) / Math.max(1, d.ap.length)),
      rg_available: stats(d.avail),
      rg_slack: stats(d.avail.map((a) => a - min)),
      rg_out_by_sink: meanMap(d.out),
    },
  ] as const;
});

if (values.json) {
  console.log(JSON.stringify(Object.fromEntries(result)));
} else {
  console.log(
    `Phase-1-Budget (engine=${values.engine}, since=${values.since ?? '-'}, Minimum ${values.min} Rg = gerechnet)`,
  );
  for (const [op, r] of result) {
    const e = r.p1_end_sol;
    const s = r.rg_slack;
    console.log(
      `\n== ${op} (Minimum ${Math.trunc(r.min_rg)} Rg): ${r.runs} Laeufe, ${r.fails} Frist-Fails | Phase-1-Ende Sol ${e.min ?? ''} / ${e.median ?? ''} / ${e.max ?? ''} (min/med/max)`,
    );
    console.log(`   Rg-Puffer (verfuegbar - Minimum): ${s.min ?? ''} / ${s.median ?? ''} / ${s.max ?? ''}`);
    console.log(`   Rg-Senken (Mittel): ${JSON.stringify(r.rg_out_by_sink)}`);
    console.log(`   AP je Regel (Mittel, Summe ${r.ap_total_mean}): ${JSON.stringify(r.ap_by_rule)}`);
  }
}
