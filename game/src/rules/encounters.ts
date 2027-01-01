// Encounters and the storm front, as phases of the Sol tick.
import { RuleError } from '../action.ts';
import { buildingById, config } from '../data.ts';
import { record } from '../events.ts';
import { reduceSeed, seededInt } from '../rng.ts';
import type { GameState } from '../state.ts';
import { apAvailable, spendAp } from './ap.ts';
import { isBroken, statusValue, workingLevel } from './economy.ts';
import { HARVESTER, INFIRMARY, SECURITY_HUB } from './ids.ts';
import { curveYield, knowledgeLevel } from './knowledge.ts';
import { levelDown } from './levelDown.ts';

type Building = GameState['buildings'][number];

const warningSols = (): number => Math.max(1, config.game.encounter.storm.warning_sols);

/** Buildings a storm can hit. The Harvester is out in the field and exempt. */
const stormTargets = (state: GameState): Building[] =>
  state.buildings
    .filter((b) => b.level > 0 && b.buildingId !== HARVESTER)
    .sort((a, b) => a.buildingId - b.buildingId || a.instanceId - b.instanceId);

/** The announced storm that has not struck yet. */
export function pendingStorm(state: GameState): { warningTick: number } | null {
  const warning = state.events
    .filter((e) => e.event === 'encounter.storm_warning')
    .filter((e) => e.tick > state.tick - warningSols() && e.tick <= state.tick)
    .at(-1);
  return warning ? { warningTick: warning.tick } : null;
}

const isSecured = (state: GameState, warningTick: number, b: { buildingId: number; instanceId: number }): boolean =>
  state.secured.some(
    (s) => s.warningTick === warningTick && s.buildingId === b.buildingId && s.instanceId === b.instanceId,
  );

/** AP the next securing costs; nothing while Sorel's helpers are there. */
export const secureAp = (state: GameState): number =>
  state.cantina.story.left.preacher > 0 ? 0 : Math.max(0, config.game.encounter.secure.ap_per_building);

export function secure(state: GameState, buildingId: number, instanceId: number): void {
  const front = pendingStorm(state);
  if (!front) throw new RuleError('no_storm_front');
  const target = { buildingId, instanceId };
  const building = stormTargets(state).find((b) => b.buildingId === buildingId && b.instanceId === instanceId);
  if (!building) throw new RuleError('not_secure_target');
  if (isBroken(building)) throw new RuleError('building_broken');
  if (isSecured(state, front.warningTick, target)) throw new RuleError('already_secured');
  const cost = secureAp(state);
  const cap = Math.max(1, config.game.encounter.secure.cap_per_sol);
  if (state.secured.filter((s) => s.tick === state.tick).length >= cap) throw new RuleError('secure_cap');
  if (apAvailable(state) < cost) throw new RuleError('ap_limit');
  spendAp(state, cost);
  const { left } = state.cantina.story;
  if (left.preacher > 0) left.preacher--;
  state.secured.push({ tick: state.tick, warningTick: front.warningTick, ...target });
  record(state, 'colony.building_secured', { building_id: buildingId, instance_id: instanceId });
}

const TIERS = ['encounter_won', 'encounter_lost', 'colony_threatened'];

/** Tier 0 holds, 1 damages, 2 destroys a level. Unsecured buildings count one tier worse. */
function strike(state: GameState, b: Building, penalty: number, hubLevel: number): number {
  const rules = config.game.encounter;
  const mitigation = hubLevel > 0 ? config.buildings.securityHub.sp_loss_mitigation_pct : 0;
  const maxStatus = buildingById(b.buildingId).maxStatusPoints;
  // PHP casts the stored status to int, also for a building that holds.
  const status = Math.trunc(b.statusPoints);
  // Judged by the condition the player last saw: the wear of this very Sol must not turn a good building bad.
  const ratio = statusValue((b.statusPoints + buildingById(b.buildingId).decayRate) / maxStatus);
  const worn = ratio >= rules.damaged_threshold_pct ? 0 : ratio >= rules.critical_threshold_pct ? 1 : 2;
  const tier = Math.min(2, worn + penalty);

  const wasBroken = isBroken(b);
  const loss = Math.round(maxStatus * rules.damaged_sp_loss_pct * (1 - mitigation));
  b.statusPoints = tier === 0 ? status : tier === 1 ? Math.max(0, status - loss) : 0;
  if (tier > 0 && b.statusPoints <= 0 && !wasBroken) levelDown(state, b, hubLevel);
  return tier;
}

function resolveStorm(state: GameState): void {
  const warningTick = state.tick - warningSols();
  if (!state.events.some((e) => e.event === 'encounter.storm_warning' && e.tick === warningTick)) return;
  const targets = stormTargets(state);
  if (targets.length === 0) return;

  const hubLevel = workingLevel(state, SECURITY_HUB);
  let worst = 0;
  const counts = { abgewehrt: 0, beschaedigt: 0, kritisch: 0 };
  for (const b of targets) {
    const penalty = isSecured(state, warningTick, b)
      ? 0
      : Math.max(0, config.game.encounter.storm.unsecured_tier_penalty);
    const tier = strike(state, b, penalty, hubLevel);
    counts[(['abgewehrt', 'beschaedigt', 'kritisch'] as const)[tier] ?? 'abgewehrt']++;
    worst = Math.max(worst, tier);
  }
  state.trustEvents.push({ tick: state.tick, type: TIERS[worst] ?? 'encounter_won' });
  record(state, 'encounter.storm_resolved', { counts });
}

const roll = (state: GameState, offset: bigint, factor: bigint): number =>
  seededInt(reduceSeed(BigInt(state.seed)) + offset + BigInt(state.tick) * factor, 0, 9999) / 10000;

const reduction = (curve: Record<string, number>, level: number): number => curveYield(curve, level) / 100;

function rollStorm(state: GameState, ramp: number): boolean {
  const count = stormTargets(state).length;
  if (count === 0 || pendingStorm(state)) return false;
  const rules = config.game.encounter.storm;
  const defense = reduction(config.game.defense_storm_risk_reduction_per_lv, knowledgeLevel(state, 'defense'));
  const chance =
    Math.min(rules.chance_cap, rules.base_chance + count * rules.chance_per_building) * (1 - defense) * ramp;
  if (roll(state, 7919n, 104729n) >= chance) return false;
  record(state, 'encounter.storm_warning');
  return true;
}

/** Deva's drill buffer softens whichever of the two below strikes first. */
function useDrillBuffer(state: GameState): boolean {
  const active = state.cantina.drillBufferActive;
  state.cantina.drillBufferActive = false;
  return active;
}

/** Pure chance: nothing the player does changes the risk. */
function rollInstability(state: GameState, ramp: number): boolean {
  const [harvester] = state.buildings
    .filter((b) => b.buildingId === HARVESTER && b.level > 0)
    .sort((a, b) => a.instanceId - b.instanceId);
  if (!harvester || harvester.placedAtTick === null) return false;
  if ((harvester.pendingUntilTick ?? -1) >= state.tick || (harvester.outageUntilTick ?? -1) >= state.tick) return false;

  const rules = config.game.encounter.instability;
  if (roll(state, 15485863n, 32452843n) >= rules.base_chance * ramp) return false;
  const cut = config.game.bar.information_pool.veteran.drill_buffer_reduction_pct;
  const sols = useDrillBuffer(state) ? Math.max(1, Math.ceil(rules.outage_sols * (1 - cut))) : rules.outage_sols;
  harvester.outageUntilTick = state.tick + sols;
  record(state, 'encounter.instability_triggered', { outage_sols: sols });
  return true;
}

/** Any colony can fall ill; an emergency (hunger or low trust) makes it far more likely. */
function rollPlague(state: GameState, ramp: number): boolean {
  const rules = config.game.encounter.plague;
  const reason = state.hunger.streak >= 3 ? 'hunger' : state.resources.trust < rules.trust_below ? 'trust' : 'chance';
  if (state.plague && state.plague.untilTick >= state.tick) return false;

  const {
    plague_risk_reduction_pct_per_level: perLevel,
    plague_risk_reduction_cap: cap,
    plague_ap_mitigation: milder,
    plague_sols_shorter_per_level: shorter,
  } = config.buildings.infirmary;
  const [infirmary] = state.buildings
    .filter((b) => b.buildingId === INFIRMARY && !isBroken(b))
    .sort((a, b) => a.instanceId - b.instanceId);
  const health = reduction(config.game.health_plague_risk_reduction_per_lv, knowledgeLevel(state, 'health'));
  const level = infirmary?.level ?? 0;
  const cut = Math.min(cap, level * perLevel + health);
  // Grouped as in PHP, so that the last bit of the float agrees.
  const base = reason === 'chance' ? rules.base_chance : rules.chance_per_sol_when_emergent;
  const chance = base * ((1 - cut) * ramp);
  if (roll(state, 179424673n, 32416187n) >= chance) return false;
  const buffered = useDrillBuffer(state);
  const sols = Math.max(1, rules.debuff_sols - level * shorter - (buffered ? 1 : 0));
  state.plague = {
    // This Sol is still to be played, so it is the first one of the wave.
    untilTick: state.tick + sols - 1,
    apReduction: buffered ? 0 : Math.max(0, rules.ap_reduction - (level > 0 ? milder : 0)),
  };
  state.trustEvents.push({ tick: state.tick, type: 'colony_threatened' });
  record(state, 'encounter.plague_triggered', {
    reason,
    hunger_streak: state.hunger.streak,
    trust_band: config.game.trust.bands.reduce((key, b) => (state.resources.trust >= b.min ? b.key : key), ''),
  });
  return true;
}

export function encounters(state: GameState): void {
  const rules = config.game.encounter;
  resolveStorm(state);

  const cooldown = rules.cooldown_sols;
  const recent = state.events.some(
    (e) => e.area === 'encounter' && e.tick >= state.tick - cooldown && !e.event.endsWith('_warning'),
  );
  if (cooldown > 0 && recent) return;
  // Phase 1 starts gently.
  const ramp = state.run.phase === 1 ? Math.min(1, state.tick / Math.max(1, rules.phase1_ramp_sols)) : 1;
  if (!rollStorm(state, ramp) && !rollInstability(state, ramp)) rollPlague(state, ramp);
}
