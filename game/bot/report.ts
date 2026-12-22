// What a run looked like, Sol by Sol: the figures the balance work reads (port of the PHP RunReport,
// same keys, so npm run budget and npm run idle read both).
import { supplyBreakdown } from '../src/api/shell.ts';
import { buildingById, config } from '../src/data.ts';
import { apAvailable, apTotal } from '../src/rules/ap.ts';
import { levelOf } from '../src/rules/economy.ts';
import { COMMAND_CENTER, HARVESTER } from '../src/rules/ids.ts';
import { foodNeed } from '../src/rules/tick.ts';
import type { BotSession, LogEntry } from './session.ts';
import * as w from './world.ts';

const AP_CATEGORY: Partial<Record<string, 'repair' | 'project' | 'action'>> = {
  repair_critical: 'repair',
  repair_maintenance: 'repair',
  repair_ship_for_flight: 'repair',
  invest_cc: 'project',
  invest_production: 'project',
  place_building: 'project',
  place_knowledge_building: 'project',
  relocate_harvester: 'project',
  research_knowledge: 'project',
  explore_tile: 'action',
  deep_scan_signal_tile: 'action',
  dispatch_mission: 'action',
  dispatch_compounds_mission: 'action',
  dispatch_find_flight: 'action',
  request_ship: 'action',
};
const DISPATCH_RULES = ['dispatch_mission', 'dispatch_compounds_mission', 'dispatch_find_flight', 'request_ship'];
const SOURCE_BUCKETS: Partial<Record<string, string>> = {
  harvester_base: 'harvester',
  geology: 'geology',
  mission_ore: 'mission',
  mission_loot: 'mission',
  cantina_guest: 'trade',
  merchant_buy: 'trade',
  find_self: 'find',
  find_flight: 'find_flight',
  import: 'import',
  recycle: 'recycling',
  cantina_concern: 'concern',
};

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const count = <T>(list: T[], key: (x: T) => string | number): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const x of list) out[key(x)] = (out[key(x)] ?? 0) + 1;
  return out;
};
const spent = (e: LogEntry): number => Math.max(0, e.ap_before - e.ap_after);

interface LedgerRow {
  sol: number;
  in: Record<string, number>;
  out: Record<string, number>;
  stock: number;
  unattributed: number;
}

function regolithSources(inflows: Record<string, number>): Record<string, number> {
  const sources: Record<string, number> = {
    harvester: 0,
    mission: 0,
    trade: 0,
    find: 0,
    find_flight: 0,
    event: 0,
    geology: 0,
    import: 0,
    recycling: 0,
    concern: 0,
    other: 0,
  };
  for (const [tag, amount] of Object.entries(inflows)) {
    const bucket = SOURCE_BUCKETS[tag] ?? 'other';
    sources[bucket] = (sources[bucket] ?? 0) + amount;
  }
  return sources;
}

function missionOrganics(b: BotSession): number {
  return sum(
    b.state.events
      .filter((e) => e.tick === b.sol && e.event === 'hangar.mission_completed')
      .map((e) => (e.params?.['rewards'] as { organics?: number } | undefined)?.organics ?? 0),
  );
}

function organics(b: BotSession, entries: LogEntry[]) {
  const sources = { agrardom: 0, mission: 0, trade: 0, event: 0 };
  const consumption = { hunger_consumed: 0, mission_dispatch_consumed: 0 };
  for (const e of entries.filter((x) => x.ok)) {
    const delta = e.organics_after - e.organics_before;
    if (e.rule === 'accept_bar_offer' && delta > 0) sources.trade += delta;
    else if (DISPATCH_RULES.includes(e.rule) && delta < 0) consumption.mission_dispatch_consumed -= delta;
    else if (e.rule === 'sol_next') {
      const reward = missionOrganics(b);
      const { need, unfed } = b.state.hunger;
      const eaten = need > 0 ? need - unfed : foodNeed(b.state);
      sources.mission += reward;
      consumption.hunger_consumed += eaten;
      sources.agrardom += Math.max(0, delta - reward + eaten);
    }
  }
  return { sources, consumption };
}

function findWaits(b: BotSession) {
  const reasons: Partial<Record<string, keyof typeof waits>> = {
    needs_level: 'needs_level',
    needs_freighter: 'needs_freighter',
    ship_inactive: 'needs_level',
    ship_busy: 'ship_busy',
    ship_worn: 'no_ship_ready',
    no_ship: 'no_ship_ready',
  };
  const waits = { needs_level: 0, needs_freighter: 0, ship_busy: 0, no_ship_ready: 0, zone_blocked: 0 };
  for (const { tile, action } of w.scannedFinds(b)) {
    const key = reasons[action.reason];
    if (!key) continue;
    waits[key]++;
    if ((key === 'needs_level' || key === 'needs_freighter') && tile.isColonyZone) waits.zone_blocked++;
  }
  return waits;
}

function objectiveMetrics(b: BotSession) {
  const { state } = b;
  const excluded: number[] = [config.knowledge.geology.id, config.knowledge.agronomy.id];
  const { order } = config.game.missions.difficulty;
  const counted: string[] = order.slice(order.indexOf(config.game.run.tasks.task_expedition_coverage.min_difficulty));
  const flown = state.missions.filter((m) => m.state === 'completed' && m.succeeded);
  return {
    research_lead: sum(state.knowledge.map((k) => k.level)),
    research_breadth: sum(state.knowledge.filter((k) => !excluded.includes(k.researchId)).map((k) => k.level)),
    expeditions: flown.filter((m) => counted.includes(m.difficulty)).length,
    mission_variety: new Set(flown.map((m) => m.key)).size,
    hangar_experience: sum(state.training.map((t) => t.level)),
    trade: state.merchant.visits.flatMap((v) => v.items).filter((i) => i.sold).length,
    cantina_circle: sum(
      state.cantina.relationships
        .map((r) => r.level)
        .sort((x, y) => y - x)
        .slice(0, 5)
        .map((level) => Math.min(level, 4)),
    ),
    maintenance_ok: state.buildings.every(
      (r) => r.level < 1 || r.statusPoints >= 0.7 * buildingById(r.buildingId).maxStatusPoints,
    ),
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((x, y) => x - y);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid] ?? 0;
  return sorted.length % 2 === 0 ? ((sorted[mid - 1] ?? 0) + hi) / 2 : hi;
}

function snapshotOf(b: BotSession, ledger: LedgerRow) {
  const { state } = b;
  const entries = b.log.filter((e) => e.sol === b.sol);
  const ap = { repair: 0, project: 0, action: 0 };
  for (const e of entries) {
    const category = AP_CATEGORY[e.rule];
    if (category) ap[category] += spent(e);
  }
  const available = apAvailable(state);
  const food = organics(b, entries);
  const supply = supplyBreakdown(state);
  const used = supply.used.buildings + supply.used.researches + supply.used.advisors;
  const shipStates: Partial<Record<string, Record<string, number>>> = {};
  for (const s of state.ships) {
    const states = (shipStates[s.shipId] ??= {});
    states[s.state] = (states[s.state] ?? 0) + 1;
  }
  return {
    sol: b.sol,
    trust: state.resources.trust,
    credits: state.resources.credits,
    regolith: state.resources.regolith,
    organics: state.resources.organics,
    hunger_streak: state.hunger.streak,
    compounds: state.resources.compounds,
    ap: {
      total: available,
      inflow: apTotal(state),
      repair_spent: ap.repair,
      project_spent: ap.project,
      action_spent: ap.action,
      ship_repair_spent: sum(entries.filter((e) => e.rule === 'repair_ship_for_flight' && e.ok).map(spent)),
      unspent: available,
    },
    ap_unspent: available,
    cc_level: levelOf(state, COMMAND_CENTER),
    advisors: state.advisors.length,
    regolith_sources: regolithSources(ledger.in),
    find_waits: findWaits(b),
    objective_metrics: objectiveMetrics(b),
    organics_sources: food.sources,
    organics_consumption: food.consumption,
    // In the order PHP reads the rows: it decides which of two equal Sols a project is listed first.
    buildings: Object.fromEntries(
      [...state.buildings]
        .sort(w.by((r) => [r.buildingId, r.instanceId]))
        .map((r) => [`${String(r.buildingId)}:${String(r.instanceId)}`, { level: r.level, ap_spend: r.apSpent }]),
    ),
    researches: Object.fromEntries(state.knowledge.map((k) => [k.researchId, { level: k.level, ap_spend: k.apSpent }])),
    ships: count(state.ships, (s) => s.shipId),
    ship_states: shipStates,
    supply: {
      used,
      cap: supply.cap,
      utilization: supply.cap > 0 ? Math.min(1, Math.max(0, used / supply.cap)) : 0,
    },
    harvester_positions: Object.fromEntries(
      state.buildings
        .filter((r) => r.buildingId === HARVESTER && r.tileX !== null)
        .map((r) => [r.instanceId, [r.tileX, r.tileY]]),
    ),
    nexus_debt: state.run.nexusDebt,
  };
}
export type Snapshot = ReturnType<typeof snapshotOf>;

/** Project lengths, the last completion and how many building sites run side by side. */
function projectMetrics(sols: Snapshot[]) {
  const state = new Map<string, { level: number; start: number | null }>();
  const durations: number[] = [];
  let last: number | null = null;
  const concurrent = sols.map(({ sol, buildings }) => {
    let active = 0;
    for (const [key, { level, ap_spend: apSpend }] of Object.entries(buildings)) {
      if (apSpend > 0) active++;
      const known = state.get(key);
      if (!known) {
        state.set(key, { level, start: apSpend > 0 ? sol : null });
        continue;
      }
      if (apSpend > 0) known.start ??= sol;
      if (level > known.level) {
        if (known.start !== null) {
          durations.push(sol - known.start);
          last = sol;
        }
        known.start = null;
      }
      known.level = level;
    }
    return active;
  });
  return {
    project_durations: durations,
    last_completion_sol: last,
    median_concurrent_projects: median(concurrent),
  };
}

export class RunReport {
  private readonly sols: Snapshot[] = [];
  private readonly ledger: LedgerRow[] = [];
  private phase2StartSol: number | null = null;

  /** Once per Sol, after the bot has acted and before the Sol ends. */
  snapshot(b: BotSession): void {
    const booked = b.regolithLedger[b.sol] ?? { in: {}, out: {} };
    const stock = b.state.resources.regolith;
    const previous = this.ledger.at(-1)?.stock ?? b.regolithStartStock;
    const row = {
      sol: b.sol,
      in: { ...booked.in },
      out: { ...booked.out },
      stock,
      unattributed: stock - previous - (sum(Object.values(booked.in)) - sum(Object.values(booked.out))),
    };
    this.ledger.push(row);
    if (b.state.run.phase >= 2) this.phase2StartSol ??= b.sol;
    this.sols.push(snapshotOf(b, row));
  }

  build(b: BotSession, truncatedAtSol?: number) {
    const { run, advisors } = b.state;
    const rejected = b.log.filter((e) => !e.ok);
    const totals = (side: 'in' | 'out') => {
      const out: Record<string, number> = {};
      for (const row of this.ledger) {
        for (const [tag, amount] of Object.entries(row[side])) out[tag] = (out[tag] ?? 0) + amount;
      }
      return Object.fromEntries(Object.entries(out).sort((x, y) => y[1] - x[1]));
    };
    const bySource = (buckets: string[]) =>
      sum(this.sols.map((s) => sum(buckets.map((bucket) => s.regolith_sources[bucket] ?? 0))));
    const zeroAp = this.sols.filter((s) => s.ap_unspent <= 0).map((s) => s.sol);
    return {
      ...(truncatedAtSol === undefined ? {} : { truncated_at_sol: truncatedAtSol }),
      outcome: {
        status: run.status,
        fail_reason: run.failReason,
        sols: b.sol,
        score: run.score ?? 0,
        nexus_debt_final: run.nexusDebt,
      },
      phase2_start_sol: this.phase2StartSol,
      objectives: run.objectives.map((o) => ({
        task_key: o.taskKey,
        current: o.current,
        target: o.target,
        completed_at: o.completedAt,
      })),
      actions: { attempted: b.log.length, ok: b.log.length - rejected.length, rejected: rejected.length },
      rejections: count(rejected, (e) => String(e.error)),
      burnout: {
        implemented: false,
        observed_lockouts: advisors.filter((a) => a.lockedUntilTick !== null).length,
        sanction_events: count(
          b.state.events.filter((e) => e.event.startsWith('run.nexus_sanction')),
          (e) => e.event,
        ),
        advisor_active_ticks: advisors.map((a) => a.activeTicks),
      },
      sols: this.sols,
      log: b.log,
      project_metrics: projectMetrics(this.sols),
      regolith_path_attribution: {
        pfad_a_geologie: bySource(['harvester', 'geology']),
        pfad_b_frachter: bySource(['mission', 'find_flight']),
        pfad_c_cantina: bySource(['trade']),
      },
      regolith_ledger: {
        start_stock: b.regolithStartStock,
        sources: totals('in'),
        sinks: totals('out'),
        per_sol: this.ledger,
      },
      zero_ap_sols: { count: zeroAp.length, sols: zeroAp },
    };
  }
}
