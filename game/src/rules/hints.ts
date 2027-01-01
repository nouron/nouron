// Onboarding hints. A hint is derived from the run; which ones the player has dismissed
// (and whether hints are on at all) belongs to the player and is passed in.
import { buildingById, config } from '../data.ts';
import type { GameState } from '../state.ts';
import { adviceList } from './advice.ts';
import { advisorId, apAvailable, capBonus } from './ap.ts';
import {
  freeSupply,
  isBroken,
  levelOf,
  levelupRegolith,
  placementCost,
  standsBroken,
  workingLevel,
} from './economy.ts';
import { FIND_MISSION } from './findFlight.ts';
import { BAR, COMMAND_CENTER, HANGAR, HARVESTER, HOUSING, SCIENCELAB, UPLINK_STATION } from './ids.ts';
import { dailySpent, takesAp } from './knowledge.ts';
import { presentCharacters } from './presence.ts';

const AGRARDOME = 41;
const PATHS = [
  { id: SCIENCELAB, suffix: 'analytik', advisor: 'scientist' },
  { id: HANGAR, suffix: 'hangar', advisor: 'pilot' },
  { id: BAR, suffix: 'cantina', advisor: 'trader' },
] as const;

/** Where AP go into knowledge; without a working lab the whole techtree opens. */
const RESEARCH = '/techtree?view=scientist';

export interface Hint {
  rank: number;
  key: string;
  textKey: string;
  textParams: Record<string, string | number>;
  targetUrl: string;
}

const built = (state: GameState, id: number): boolean =>
  state.buildings.some((b) => b.buildingId === id && b.level >= 1);
const placed = (state: GameState, id: number): boolean =>
  state.buildings.some((b) => b.buildingId === id && b.tileX !== null);
const capLeft = (state: GameState, b: GameState['buildings'][number]): number =>
  config.game.build.ap_cap_per_sol.base + capBonus(state, 'engineer') - (b.apCapTick === state.tick ? b.apCapSpent : 0);

function exploreCost(ring: number): number {
  const perRing: Partial<Record<string, number>> = config.game.colony.explore_cost_per_ring;
  return perRing[String(ring)] ?? config.game.colony.explore_cost_default;
}

function cheapestFog(state: GameState): number | null {
  const rings = state.tiles.filter((t) => !t.isExplored).map((t) => t.ring);
  return rings.length === 0 ? null : exploreCost(Math.min(...rings));
}

function constructionAvailable(state: GameState): boolean {
  return state.buildings.some((b) => {
    const isCc = b.buildingId === COMMAND_CENTER;
    if ((b.tileX === null && !isCc) || isBroken(b)) return false;
    const { maxLevel } = buildingById(b.buildingId);
    if (maxLevel !== null && b.level >= maxLevel) return false;
    if (capLeft(state, b) < 1) return false;
    if (!isCc && levelOf(state, COMMAND_CENTER) < b.level + 1 - config.game.building_cc_level_offset) return false;
    const due = b.level === 0 && b.tileX !== null ? 0 : levelupRegolith(b.buildingId, b.level + 1);
    return b.apSpent > 0 || due <= state.resources.regolith;
  });
}

/** Whether somebody in the cantina still takes a conversation today. */
function somebodyToTalkTo(state: GameState): boolean {
  // seat() stores the cast of the Sol; a hint must not change the run.
  const present = presentCharacters({ ...state, cantina: { ...state.cantina } });
  return present.some((character) => {
    const level = state.cantina.relationships.find((r) => r.character === character)?.level ?? 0;
    return level < config.path_depth.max_level && dailySpent(state, `conversation:${character}`) === 0;
  });
}

function spendTarget(state: GameState): { suffix: string; url: string } | null {
  const ap = apAvailable(state);
  if (ap < 1) return null;
  if (built(state, SCIENCELAB) && Object.values(config.knowledge).some((k) => takesAp(state, k.id)))
    return { suffix: 'research', url: RESEARCH };
  const fog = cheapestFog(state);
  if (fog !== null && ap >= fog) return { suffix: 'navigation', url: '/colony' };
  if (built(state, BAR) && somebodyToTalkTo(state)) return { suffix: 'economy', url: '/cantina' };
  if (constructionAvailable(state)) return { suffix: 'construction', url: '/colony' };
  return workingLevel(state, HANGAR) > 0 && state.ships.some((s) => s.state === 'docked')
    ? { suffix: 'hangar', url: '/hangar' }
    : { suffix: 'blocked', url: '/colony' };
}

function canPlace(state: GameState, id: number): boolean {
  if (apAvailable(state) < 1) return false;
  const cost = placementCost(id);
  if (cost.regolith > 0 && state.resources.regolith < cost.regolith) return false;
  if (cost.compounds > 0 && state.resources.compounds < cost.compounds) return false;
  const supply = buildingById(id).supplyCost;
  return supply <= 0 || freeSupply(state) >= supply;
}

function pathChoiceOpen(state: GameState): boolean {
  if (!placed(state, AGRARDOME)) return false;
  const cc = levelOf(state, COMMAND_CENTER);
  const required = Math.min(...PATHS.map((p) => buildingById(p.id).requiredBuildingLevel ?? 0));
  const standing = state.buildings.filter((b) => b.tileX !== null && PATHS.some((p) => p.id === b.buildingId));
  return cc >= Math.max(1, required) && cc >= standing.length + 1 + config.game.path_building_gate.cc_level_offset;
}

/** The path building the free advisor slot is announced for: the earliest one whose advisor is missing. */
function slot2Path(state: GameState) {
  const shipArrived = state.ships.some((s) => s.state === 'docked' || s.state === 'dispatched');
  const candidates = PATHS.flatMap((path) => {
    if (path.id === HANGAR && !shipArrived) return [];
    if (state.advisors.some((a) => a.personellId === advisorId(path.advisor))) return [];
    return state.buildings
      .filter((b) => b.buildingId === path.id && b.level >= 1)
      .map((b) => ({ path, tick: b.placedAtTick ?? Number.MAX_SAFE_INTEGER }));
  });
  // The sort is stable, so ties keep the order of PATHS.
  return candidates.sort((a, b) => a.tick - b.tick)[0]?.path ?? null;
}

function mostDamaged(state: GameState): string | null {
  const ratio = (b: GameState['buildings'][number]) => b.statusPoints / buildingById(b.buildingId).maxStatusPoints;
  const [worst] = state.buildings
    .filter((b) => b.level >= 1)
    .sort((a, b) => ratio(a) - ratio(b) || a.buildingId - b.buildingId || a.instanceId - b.instanceId);
  return worst ? buildingById(worst.buildingId).name : null;
}

function harvesterRunsLow(state: GameState): boolean {
  const limits: Partial<Record<string, number>> = config.game.harvester.resource_max;
  return state.buildings.some((b) => {
    if (b.buildingId !== HARVESTER || b.level <= 0) return false;
    if (b.pendingUntilTick !== null && b.pendingUntilTick >= state.tick) return false;
    const tile = state.tiles.find((t) => t.q === b.tileX && t.r === b.tileY);
    const max = tile ? (limits[tile.tileType] ?? 0) : 0;
    if (!tile || max <= 0) return false;
    return Math.min(tile.resourceAmount ?? max, max) / max < config.game.harvester.low_regolith_warning_pct;
  });
}

const spareDeposit = (state: GameState): boolean => {
  const limits: Partial<Record<string, number>> = config.game.harvester.resource_max;
  return state.tiles.some(
    (x) =>
      x.isExplored &&
      !x.isColonyZone &&
      (limits[x.tileType] ?? 0) > 0 &&
      (x.resourceAmount ?? 1) > 0 &&
      !state.buildings.some((b) => b.tileX === x.q && b.tileY === x.r),
  );
};

/** A scanned find waits, a ship stands ready, and no flight has fetched one yet. */
const firstFindFlight = (state: GameState): boolean =>
  state.tiles.some((x) => x.isDeepScanned && x.eventType?.startsWith('find_')) &&
  state.ships.some((s) => s.state === 'docked') &&
  !standsBroken(state, HANGAR) &&
  !state.missions.some((m) => m.key === FIND_MISSION);

const DANGERS = ['encounter.storm_warning', 'encounter.instability_triggered', 'encounter.plague_triggered'];

/** Every hint that applies right now, most important first. The last two always leave one standing. */
export function hintList(
  state: GameState,
  t: (key: string, params?: Record<string, string | number>) => string,
): Hint[] {
  const rules = config.game.onboarding;
  const sol = state.run.status === 'active' ? state.tick : 0;
  const ap = apAvailable(state);
  const list: Hint[] = [];
  let rank = 0;
  const hint = (
    active: boolean,
    key: string,
    targetUrl: string,
    textKey = `colony.onboarding_${key}`,
    textParams: () => Hint['textParams'] = () => ({}),
  ): void => {
    rank++;
    if (active) list.push({ rank, key, textKey, textParams: textParams(), targetUrl });
  };

  const noEngineer = !state.advisors.some((a) => a.personellId === advisorId('engineer'));
  const urgent = state.buildings.some((b) => b.level >= 1 && b.statusPoints <= rules.hint_repair_urgent_sp);
  const harvesterInZone = state.buildings.some(
    (b) => b.buildingId === HARVESTER && state.tiles.some((x) => x.isColonyZone && x.q === b.tileX && x.r === b.tileY),
  );
  const worn = state.buildings.some(
    (b) =>
      b.level >= 1 &&
      b.statusPoints < buildingById(b.buildingId).maxStatusPoints * config.game.repair.display_threshold,
  );
  const openSite = state.buildings.some(
    (b) => ((b.tileX !== null && b.level === 0) || b.apSpent > 0) && !isBroken(b) && capLeft(state, b) > 0,
  );
  const slot2 = slot2Path(state);
  const cc = state.buildings.find((b) => b.buildingId === COMMAND_CENTER);
  const open = pathChoiceOpen(state);
  const cantinaReady = sol >= rules.hint_no_cantina_after_tick && open && levelOf(state, HOUSING) >= 1;
  const labReady = sol >= rules.hint_no_analytik_after_tick && open;
  const hangarReady = sol >= rules.hint_no_hangar_after_tick && open;
  const fog = cheapestFog(state);
  const scouted = state.tiles.filter((x) => x.isExplored && x.ring > 1).length;
  const spend = spendTarget(state);
  const firstDanger = state.events.find((e) => DANGERS.includes(e.event))?.tick;

  hint(noEngineer, 'hint_1', '/advisors');
  hint(urgent, 'hint_repair_urgent', '/colony');
  hint(harvesterInZone, 'hint_2', '/colony');
  hint(
    sol >= rules.hint_no_agrardome_after_tick &&
      levelOf(state, HARVESTER) >= 1 &&
      !placed(state, AGRARDOME) &&
      canPlace(state, AGRARDOME),
    'hint_agrardome',
    '/colony?build=41',
  );
  hint(worn, 'hint_repair', '/colony', undefined, () => {
    const name = mostDamaged(state);
    return { building: name === null ? '' : t(`techtree.${name}`) };
  });
  hint(
    harvesterRunsLow(state),
    'hint_harvester_low_regolith',
    '/colony',
    `colony.onboarding_hint_harvester_low_regolith${spareDeposit(state) ? '' : '_explore'}`,
  );
  hint(!noEngineer && !harvesterInZone && !urgent && openSite && ap > 0, 'hint_invest_site', '/colony');
  hint(
    levelOf(state, COMMAND_CENTER) >= 2 &&
      Math.min(levelOf(state, COMMAND_CENTER), config.game.advisor.max_slots) > state.advisors.length &&
      slot2 !== null,
    'hint_advisor_slot2',
    '/advisors',
    `colony.onboarding_hint_advisor_slot2${slot2 ? `_${slot2.suffix}` : ''}`,
  );
  hint(
    !PATHS.some((p) => placed(state, p.id)) && [cantinaReady, labReady, hangarReady].filter(Boolean).length >= 2,
    'hint_build_priority',
    '/colony',
  );
  hint(cantinaReady && !placed(state, BAR) && canPlace(state, BAR), 'hint_6', '/colony?build=52');
  hint(labReady && !placed(state, SCIENCELAB) && canPlace(state, SCIENCELAB), 'hint_analytik', '/colony?build=31');
  hint(hangarReady && !placed(state, HANGAR) && canPlace(state, HANGAR), 'hint_hangar_path', '/colony?build=44');
  hint(
    sol >= rules.hint_cc_upgrade_after_tick &&
      (cc?.level ?? 0) < 2 &&
      (cc?.apSpent ?? 0) === 0 &&
      levelOf(state, AGRARDOME) >= 1,
    'hint_3',
    '/colony',
  );
  hint(
    levelOf(state, COMMAND_CENTER) >= (buildingById(UPLINK_STATION).requiredBuildingLevel ?? 0) &&
      !placed(state, UPLINK_STATION) &&
      canPlace(state, UPLINK_STATION),
    'hint_uplink',
    `/colony?build=${String(UPLINK_STATION)}`,
  );
  hint(
    sol <= rules.hint_explore_until_tick &&
      fog !== null &&
      scouted < rules.hint_explore_max_explored_tiles &&
      ap >= fog,
    'hint_explore',
    '/colony',
    undefined,
    () => ({ ring2: exploreCost(2), ring3: exploreCost(3) }),
  );
  hint(sol >= rules.hint_no_knowledge_after_tick && !state.knowledge.some((k) => k.level > 0), 'hint_4', RESEARCH);
  hint(sol >= rules.hint_trust_min_ticks && state.resources.trust < rules.hint_trust_threshold, 'hint_5', '/colony');
  rank++;
  for (const { key, advisor } of adviceList(state, t)) {
    const textParams = { advisor: t(`advisors.${advisor}`) };
    list.push({
      rank,
      key,
      textKey: 'colony.onboarding_hint_advice',
      textParams,
      targetUrl: `/advisors?advisor=${advisor}`,
    });
  }
  hint(firstDanger !== undefined && state.tick - firstDanger < rules.hint_encounter_sols, 'hint_encounter', '/colony');
  hint(firstFindFlight(state), 'hint_find_flight', '/hangar');
  hint(
    spend !== null,
    'hint_spend_remaining_ap',
    spend?.url ?? '/colony',
    `colony.onboarding_hint_spend_ap_${spend?.suffix ?? 'construction'}`,
  );
  hint(spend === null, 'hint_end_sol', '/colony', 'colony.onboarding_end_sol');
  return list;
}

/** What the hint bar shows. */
export function activeHint(
  state: GameState,
  t: (key: string, params?: Record<string, string | number>) => string,
  dismissed: readonly string[],
): Hint | null {
  return hintList(state, t).find((h) => !dismissed.includes(h.key)) ?? null;
}
