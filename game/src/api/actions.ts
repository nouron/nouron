// The colony screen's write endpoints: run the rule, then answer what ColonyController answers.
import { buildingById, config } from '../data.ts';
import { act, type Action, repairAp } from '../rules/actions.ts';
import { apAvailable } from '../rules/ap.ts';
import {
  freeSupply,
  isBroken,
  levelupRegolith,
  placementCost,
  reservesFirstLevel,
  supplyCap,
} from '../rules/economy.ts';
import { pendingStorm, secureAp } from '../rules/encounters.ts';
import { BAR, COMMAND_CENTER, HANGAR, HARVESTER, SCIENCELAB, UPLINK_STATION } from '../rules/ids.ts';
import { phaseProgress, solReport } from '../rules/solReport.ts';
import { staffingShare } from '../rules/tick.ts';
import type { GameState } from '../state.ts';
import { buildingRow, tileView, tileViews } from './colony.ts';
import type { Ctx, Res, Routes } from './index.ts';
import type { RunEntry } from './session.ts';
import { colonistsOverview, hintView } from './shell.ts';

const PATHS = new Set([SCIENCELAB, HANGAR, BAR]);
const POPUPS: Partial<Record<number, string>> = {
  [SCIENCELAB]: 'sciencelab',
  [HANGAR]: 'hangar',
  [BAR]: 'bar',
  [UPLINK_STATION]: 'uplink',
};

type Fields = Record<string, unknown>;

/** fetchBuildingRow selects one column more than the colony screen's list. */
const actionRow = (state: GameState, b: GameState['buildings'][number], t: Ctx['t']) => ({
  ...buildingRow(state, b, t),
  max_instances: buildingById(b.buildingId).maxInstances,
});
const int = (value: unknown, fallback = 0): number => {
  const n = Number(value ?? fallback);
  return Number.isInteger(n) ? n : fallback;
};

function withRun(handler: (ctx: Ctx, run: RunEntry, body: Fields) => Res) {
  return (ctx: Ctx): Res => {
    const run = ctx.session.run;
    if (run?.state.run.status !== 'active') return { status: 404, body: { message: 'Not Found' } };
    return handler(ctx, run, (ctx.body ?? {}) as Fields);
  };
}

const currentAp = (state: GameState) => ({
  apAvailable: apAvailable(state),
  regolith: state.resources.regolith,
  werkstoffe: state.resources.compounds,
  freeSupply: freeSupply(state),
});

const colonists = (state: GameState) => ({
  ...colonistsOverview(state),
  staffing_pct: Math.round(staffingShare(state) * 100),
});

const fail = (error: string, message: string, extra: Fields = {}): Res => ({
  status: 422,
  body: { ok: false, error, message, ...extra },
});

function apply(ctx: Ctx, run: RunEntry, action: Action) {
  const outcome = act(run.state, action);
  if (outcome.ok) run.state = outcome.state;
  return outcome;
}

function tileAction(type: 'explore' | 'deepScan' | 'salvage') {
  return withRun((ctx, run, body) => {
    const { t, session } = ctx;
    const [q, r] = [int(body.q), int(body.r)];
    const outcome = apply(ctx, run, { type, q, r });
    if (!outcome.ok) {
      if (type === 'deepScan' && outcome.error === 'no_nav_ap') {
        return fail(outcome.error, t('colony.error_no_nav_ap_2', { ap: config.game.finds.scan_ap }));
      }
      return fail(outcome.error, t(`colony.error_${outcome.error}`));
    }
    const { state } = run;
    const tile = state.tiles.find((x) => x.q === q && x.r === r);
    if (!tile) throw new Error('tile vanished');
    return {
      body: {
        ok: true,
        tile: tileView(state, tile, t),
        ...currentAp(state),
        organika: state.resources.organics,
        activeHint: hintView(state, session.profile, t),
      },
    };
  });
}

function placeFailure(ctx: Ctx, state: GameState, id: number, error: string): Res {
  const { t } = ctx;
  switch (error) {
    case 'ap_limit':
      return fail(error, t('colony.onboarding_trigger_ap_limit'), { current: apAvailable(state) });
    case 'supply_limit':
      return fail(error, t('colony.onboarding_trigger_supply_full'));
    case 'resource_limit': {
      const cost = placementCost(id);
      const listed = Object.entries({ 3: cost.regolith, 4: cost.compounds }).filter(([, amount]) => amount > 0);
      return fail(error, t('colony.error_insufficient_resources'), { cost: Object.fromEntries(listed) });
    }
    case 'build_cc_required': {
      const level = buildingById(id).requiredBuildingLevel ?? 0;
      return fail(error, t('colony.build_locked_cc', { level }), { required_cc_level: level });
    }
    case 'path_building_gate': {
      const placed = state.buildings.filter((b) => b.tileX !== null && PATHS.has(b.buildingId)).length;
      const level = placed + 1 + config.game.path_building_gate.cc_level_offset;
      return fail(error, t('colony.error_path_building_gate', { level }), { required_cc_level: level });
    }
    default:
      return fail(error, t(`colony.error_${error}`));
  }
}

const place = withRun((ctx, run, body) => {
  const { t, session } = ctx;
  const id = int(body.building_id);
  const before = run.state;
  const outcome = apply(ctx, run, { type: 'place', buildingId: id, q: int(body.q), r: int(body.r) });
  if (!outcome.ok) return placeFailure(ctx, before, id, outcome.error);

  const { state } = run;
  const placed = state.buildings
    .filter((b) => b.buildingId === id)
    .reduce((a, b) => (b.instanceId > a.instanceId ? b : a));
  let tip = {};
  if (id === HARVESTER) {
    const { dismissed } = session.profile;
    tip = { showHarvesterMoveTip: !dismissed.includes('harvester_move_shown') };
    if (!dismissed.includes('harvester_move_shown')) dismissed.push('harvester_move_shown');
  }
  return {
    body: {
      ok: true,
      building: actionRow(state, placed, t),
      ...tip,
      ...currentAp(state),
      activeHint: hintView(state, session.profile, t),
    },
  };
});

function investFailure(ctx: Ctx, state: GameState, id: number, instanceId: number, error: string): Res {
  const { t } = ctx;
  const row = state.buildings.find((b) => b.buildingId === id && b.instanceId === instanceId);
  switch (error) {
    case 'ap_limit':
      return fail(error, t('colony.onboarding_trigger_ap_limit'), { current: 0 });
    case 'building_cc_gate': {
      const level = (row?.level ?? 0) + 1 - config.game.building_cc_level_offset;
      return fail(error, t('colony.error_building_cc_gate', { level }), { required_cc_level: level });
    }
    case 'building_ap_cap': {
      const cap = row ? buildingRow(state, row, t).ap_cap.cap : 0;
      return fail(error, t('colony.error_building_ap_cap', { cap }), { cap });
    }
    case 'resource_limit': {
      const due = row && !reservesFirstLevel(row) ? levelupRegolith(id, row.level + 1) : 0;
      return fail(error, t('colony.error_insufficient_resources'), { cost: { 3: due } });
    }
    default:
      return fail(error, t(`colony.error_${error}`));
  }
}

const invest = withRun((ctx, run, body) => {
  const { t, session } = ctx;
  const [id, instanceId] = [int(body.building_id), int(body.instance_id, 1)];
  const before = run.state;
  const outcome = apply(ctx, run, { type: 'invest', buildingId: id, instanceId, ap: int(body.ap, 1) });
  if (!outcome.ok) return investFailure(ctx, before, id, instanceId, outcome.error);

  const { state } = run;
  const row = state.buildings.find((b) => b.buildingId === id && b.instanceId === instanceId);
  if (!row) throw new Error('building vanished');
  const view = actionRow(state, row, t);
  const leveled = outcome.info.leveledUp ?? false;
  const tail = { applied: outcome.info.applied ?? 0, stopped_by: outcome.info.stoppedBy ?? null };

  if (leveled && id === COMMAND_CENTER) {
    return {
      body: {
        ok: true,
        building: view,
        leveled_up: true,
        tiles: tileViews(state, t, false),
        activeHint: hintView(state, session.profile, t),
        phase_progress: phaseProgress(state, t),
        ap_cap: view.ap_cap,
        ...currentAp(state),
        colonists: colonists(state),
        ...tail,
      },
    };
  }

  const first = leveled && row.level === 1;
  let popup = null;
  const stem = POPUPS[id];
  const { profile } = session;
  if (first && stem && profile.hintsEnabled && !profile.dismissed.includes(`built_${stem}`)) {
    profile.dismissed.push(`built_${stem}`);
    popup = { title: t(`colony.built_popup_${stem}_title`), text: t(`colony.built_popup_${stem}_text`) };
  }
  return {
    body: {
      ok: true,
      building: view,
      leveled_up: leveled,
      nav_unlocked: first && PATHS.has(id),
      completion_popup: popup,
      ap_cap: view.ap_cap,
      activeHint: hintView(state, profile, t),
      ...(leveled ? { phase_progress: phaseProgress(state, t), colonists: colonists(state) } : {}),
      ...currentAp(state),
      ...tail,
    },
  };
});

const repair = withRun((ctx, run, body) => {
  const { t, session } = ctx;
  const [id, instanceId] = [int(body.building_id), int(body.instance_id, 1)];
  const outcome = apply(ctx, run, { type: 'repair', buildingId: id, instanceId });
  if (!outcome.ok) {
    return outcome.error === 'ap_limit'
      ? fail(outcome.error, t('colony.onboarding_trigger_ap_limit'), { current: 0 })
      : fail(outcome.error, t(`colony.error_${outcome.error}`));
  }
  const { state } = run;
  if (!session.profile.dismissed.includes('hint_repair')) session.profile.dismissed.push('hint_repair');
  const row = state.buildings.find((b) => b.buildingId === id && b.instanceId === instanceId);
  if (!row) throw new Error('building vanished');
  return {
    body: {
      ok: true,
      building: actionRow(state, row, t),
      repairAp: repairAp(state),
      activeHint: hintView(state, session.profile, t),
      ...currentAp(state),
    },
  };
});

const secure = withRun((ctx, run, body) => {
  const { t } = ctx;
  const outcome = apply(ctx, run, {
    type: 'secure',
    buildingId: int(body.building_id),
    instanceId: int(body.instance_id, 1),
  });
  if (!outcome.ok) return fail(outcome.error, t(`colony.error_${outcome.error}`));
  return { body: { ok: true, stormFront: stormOutlook(run.state, t), apAvailable: apAvailable(run.state) } };
});

export function stormOutlook(state: GameState, t: Ctx['t']) {
  const front = pendingStorm(state);
  if (!front) return null;
  const rules = config.game.encounter;
  return {
    sols_left: front.warningTick + Math.max(1, rules.storm.warning_sols) - state.tick,
    secure_cost: secureAp(state),
    cap_left: Math.max(
      0,
      Math.max(1, rules.secure.cap_per_sol) - state.secured.filter((s) => s.tick === state.tick).length,
    ),
    buildings: state.buildings
      .filter((b) => b.level > 0 && b.buildingId !== HARVESTER && !isBroken(b))
      .sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId)
      .map((b) => ({
        building_id: b.buildingId,
        instance_id: b.instanceId,
        building_key: buildingById(b.buildingId).name,
        label: t(`techtree.${buildingById(b.buildingId).name}`),
        secured: state.secured.some(
          (s) => s.warningTick === front.warningTick && s.buildingId === b.buildingId && s.instanceId === b.instanceId,
        ),
      })),
  };
}

/** Workplaces as the teardown preview counts them: stored cap minus free supply. */
const jobs = (state: GameState) => state.resources.supply - freeSupply(state);

function leveldownPreview(ctx: Ctx, run: RunEntry): Res {
  const [id, instanceId] = [int(ctx.query.building_id), int(ctx.query.instance_id)];
  const synced = structuredClone(run.state);
  synced.resources.supply = supplyCap(synced);
  const outcome = act(synced, { type: 'leveldown', buildingId: id, instanceId });
  if (!outcome.ok) return fail(outcome.error, ctx.t(`colony.error_${outcome.error}`));

  const find = (state: GameState) => state.buildings.find((b) => b.buildingId === id && b.instanceId === instanceId);
  const [before, after] = [find(synced), find(outcome.state)];
  if (!before) throw new Error('building vanished');
  const released = before.tileX !== null && (after?.tileX ?? null) === null;
  const [was, is] = [colonistsOverview(synced), colonistsOverview(outcome.state)];
  return {
    body: {
      ok: true,
      building_id: id,
      instance_id: instanceId,
      current_level: before.level,
      new_level: after?.level ?? 0,
      construction_cancelled: before.level === 0,
      ap_forfeited: before.apSpent,
      freed_workplaces: jobs(synced) - jobs(outcome.state),
      colonists_lost: was.colonists - is.colonists,
      unfilled_now: was.unfilled,
      unfilled_after: is.unfilled,
      tile_released: released,
      released_tile: released ? { q: before.tileX, r: before.tileY } : null,
    },
  };
}

const leveldown = withRun((ctx, run, body) => {
  const { t, session } = ctx;
  const [id, instanceId] = [int(body.building_id), int(body.instance_id)];
  const find = (state: GameState) => state.buildings.find((b) => b.buildingId === id && b.instanceId === instanceId);
  const before = find(run.state);
  const outcome = apply(ctx, run, { type: 'leveldown', buildingId: id, instanceId });
  if (!outcome.ok) return fail(outcome.error, t(`colony.error_${outcome.error}`));

  const { state } = run;
  const row = find(state);
  if (!before || !row) throw new Error('building vanished');
  const released = before.tileX !== null && row.tileX === null;
  return {
    body: {
      ok: true,
      level: row.level,
      construction_cancelled: before.level === 0,
      tile_released: released,
      released_tile: released ? { q: before.tileX, r: before.tileY } : null,
      building: actionRow(state, row, t),
      activeHint: hintView(state, session.profile, t),
      ...currentAp(state),
      colonists: colonists(state),
    },
  };
});

const nextSol = withRun((ctx, run) => {
  const before = run.state;
  const outcome = apply(ctx, run, { type: 'endSol' });
  if (!outcome.ok) return { status: 422, body: { error: outcome.error } };
  const [was, is] = [before.resources, run.state.resources];
  // For the command center: what the Sol changed, net.
  run.lastSolDeltas = {
    regolith: is.regolith - was.regolith,
    werkstoffe: is.compounds - was.compounds,
    organika: is.organics - was.organics,
    credits: is.credits - was.credits,
    trust: is.trust - was.trust,
  };
  const report = solReport(before, run.state, ctx.t);
  return { body: run.state.run.status === 'active' ? report : { ...report, result_url: `/run/${String(run.id)}` } };
});

const sanction = withRun((ctx, run, body) => {
  const choice = body.choice === 'fee' ? 'fee' : 'advisor';
  const outcome = apply(ctx, run, { type: 'answerSanction', choice, personellId: int(body.personell_id) });
  if (!outcome.ok) return fail(outcome.error, ctx.t(`colony.${outcome.error}`));
  return { body: { ok: true } };
});

const dismiss = withRun(({ t, session }, run, body) => {
  const key = typeof body.hint_key === 'string' ? body.hint_key : '';
  if (key === '' || key.length > 20) return { status: 422, body: { message: t('validation.required') } };
  if (!session.profile.dismissed.includes(key)) session.profile.dismissed.push(key);
  return { body: { ok: true, hint: hintView(run.state, session.profile, t) } };
});

export const actionRoutes: Routes = {
  'POST /colony/tile/explore': tileAction('explore'),
  'POST /colony/tile/deep-scan': tileAction('deepScan'),
  'POST /colony/tile/salvage': tileAction('salvage'),
  'POST /colony/building/place': place,
  'POST /colony/building/invest': invest,
  'POST /colony/building/repair': repair,
  'POST /colony/building/secure': secure,
  'POST /colony/building/leveldown': leveldown,
  'GET /colony/building/leveldown-preview': withRun((ctx, run) => leveldownPreview(ctx, run)),
  'POST /sol/next': nextSol,
  'POST /nexus/sanction': sanction,
  'POST /hint/dismiss': dismiss,
};
