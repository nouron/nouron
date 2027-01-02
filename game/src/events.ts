// Every event the rules can write, with its details, and the one function that writes them.
// The comm log, the Sol report and some rules read them back by name.
import type { BonusResult } from './rules/knowledge.ts';
import type { RequestKind } from './rules/nexusEffects.ts';
import type { GameState } from './state.ts';

/** Without details. */
type None = undefined;
interface Request {
  kind: RequestKind;
}
type Bonus = BonusResult & { source?: string };
interface Instance {
  building_id: number;
  instance_id: number;
}

export interface EventParams {
  'colony.building_invested': Instance & { ap_spend: number; level_up: boolean; new_level: number };
  'colony.building_placed': Instance;
  'colony.building_repaired': Instance & { status_points: number; max_status_points: number };
  'colony.building_secured': Instance;
  'colony.compounds_imported': { amount: number; cost: number };
  'colony.home_channel_opened': None;
  'colony.nexus_delivery': { regolith: number; organics: number; compounds: number };
  'colony.nexus_import_delivered': { resource_id: number; amount: number };
  'colony.nexus_import_requested': { resource_id: number; amount: number; cost: number; arrives: number };
  'colony.nexus_repayment': { cost: number };
  'colony.passive_credits': { subsidy: number; relay_bonus: number; total: number };
  'colony.pathdepth_invested': {
    kind: 'family' | 'character';
    key: string;
    ap_spend: number;
    level: number;
    leveled_up: boolean;
  };
  'colony.stipend_purchased': { tier: string; cost: number };
  'colony.tile_deep_scanned': None;
  'colony.tile_explored': None;
  'colony.building_broken': { building_id: number; instance_id: number };
  'colony.tile_salvaged': { rg: number; compounds?: number };
  'encounter.instability_triggered': { outage_sols: number };
  'encounter.plague_triggered': { reason: 'hunger' | 'trust' | 'chance'; hunger_streak: number; trust_band: string };
  'encounter.storm_resolved': { counts: { abgewehrt: number; beschaedigt: number; kritisch: number } };
  'encounter.storm_warning': None;
  'hangar.gift_drone': None;
  'hangar.mission_aborted': { mission_key: string };
  'hangar.mission_completed': { mission_key: string; rewards: Record<string, number> };
  'hangar.mission_failed': { mission_key: string; find_missing?: boolean };
  'knowledge.bonus_breakthrough': Bonus;
  'knowledge.bonus_lapsed': Bonus;
  'knowledge.bonus_progress': Bonus;
  'merchant.visit': None;
  'onboarding.nexus_briefing': None;
  'run.nexus_countdown_sol80': None;
  'run.nexus_home_channel': None;
  'run.nexus_notice_sol50': None;
  'run.nexus_phase1_warning': None;
  'run.nexus_request': Request;
  'run.nexus_request_accepted': Request;
  'run.nexus_request_lapsed': Request;
  'run.nexus_request_refused': Request;
  'run.nexus_sanction_fee': None;
  'run.nexus_sanction_lapsed': None;
  'run.nexus_sanction_sol65': None;
  'run.nexus_sanction_withdrawn': None;
  'run.nexus_supply_drop': None;
  'run.nexus_trust_critical': None;
  'run.nexus_debt_warning': None;
  'run.nexus_warning_sol30': None;
  'run.nexus_warning_sol50': None;
  'run.phase1_complete': None;
  'run.run_completed': None;
  'run.run_failed_nexus_debt': None;
  'run.run_failed_phase1_deadline': None;
  'run.run_failed_time': None;
  'run.run_failed_trust': None;
  'run.sol_advanced': None;
  'techtree.advisor_hired': { advisor_type: string; credits_cost: number };
  'techtree.level_down': {
    entity_type: 'building';
    entity_name: string;
    new_level: number;
    tech_id: number;
    instance_id: number;
  };
  'trade.bar_accepted': {
    give_resource_id: number;
    give_amount: number;
    get_resource_id: number;
    get_amount: number;
  };
  'trade.bar_encounter_auction': None;
  'trade.bar_encounter_contract': None;
  'trade.bar_encounter_wager': None;
  'trade.bar_negotiated': None;
  'trade.merchant_purchase': { item: string; cost: number };
}

export type EventName = keyof EventParams;
/** Events that carry no details. */
export type PlainEvent = { [K in EventName]: EventParams[K] extends None ? K : never }[EventName];

export type GameEvent = {
  [K in EventName]: { tick: number; event: K; area: string } & (EventParams[K] extends None
    ? { params?: None }
    : { params: EventParams[K] });
}[EventName];

/** The part of the game an event belongs to. */
export const EVENT_AREAS: Record<EventName, string> = {
  'colony.building_invested': 'colony',
  'colony.building_placed': 'colony',
  'colony.building_repaired': 'colony',
  'colony.building_secured': 'colony',
  'colony.compounds_imported': 'colony',
  'colony.home_channel_opened': 'colony',
  'colony.nexus_delivery': 'colony',
  'colony.nexus_import_delivered': 'colony',
  'colony.nexus_import_requested': 'colony',
  'colony.nexus_repayment': 'colony',
  'colony.passive_credits': 'colony',
  'colony.pathdepth_invested': 'colony',
  'colony.stipend_purchased': 'colony',
  'colony.tile_deep_scanned': 'colony',
  'colony.tile_explored': 'colony',
  'colony.building_broken': 'colony',
  'colony.tile_salvaged': 'colony',
  'encounter.instability_triggered': 'encounter',
  'encounter.plague_triggered': 'encounter',
  'encounter.storm_resolved': 'encounter',
  'encounter.storm_warning': 'encounter',
  'hangar.gift_drone': 'colony',
  'hangar.mission_aborted': 'colony',
  'hangar.mission_completed': 'colony',
  'hangar.mission_failed': 'colony',
  'knowledge.bonus_breakthrough': 'knowledge',
  'knowledge.bonus_lapsed': 'knowledge',
  'knowledge.bonus_progress': 'knowledge',
  'merchant.visit': 'colony',
  'onboarding.nexus_briefing': 'nexus',
  'run.nexus_countdown_sol80': 'run',
  'run.nexus_home_channel': 'run',
  'run.nexus_notice_sol50': 'run',
  'run.nexus_phase1_warning': 'run',
  'run.nexus_request': 'run',
  'run.nexus_request_accepted': 'run',
  'run.nexus_request_lapsed': 'run',
  'run.nexus_request_refused': 'run',
  'run.nexus_sanction_fee': 'run',
  'run.nexus_sanction_lapsed': 'run',
  'run.nexus_sanction_sol65': 'run',
  'run.nexus_sanction_withdrawn': 'run',
  'run.nexus_supply_drop': 'run',
  'run.nexus_trust_critical': 'run',
  'run.nexus_debt_warning': 'run',
  'run.nexus_warning_sol30': 'run',
  'run.nexus_warning_sol50': 'run',
  'run.phase1_complete': 'run',
  'run.run_completed': 'run',
  'run.run_failed_nexus_debt': 'run',
  'run.run_failed_phase1_deadline': 'run',
  'run.run_failed_time': 'run',
  'run.run_failed_trust': 'run',
  'run.sol_advanced': 'run',
  'techtree.advisor_hired': 'techtree',
  'techtree.level_down': 'techtree',
  'trade.bar_accepted': 'trade',
  'trade.bar_encounter_auction': 'trade',
  'trade.bar_encounter_contract': 'trade',
  'trade.bar_encounter_wager': 'trade',
  'trade.bar_negotiated': 'trade',
  'trade.merchant_purchase': 'trade',
};

/** Writes an event, on the current Sol unless `tick` says otherwise. */
export function record<K extends EventName>(
  state: GameState,
  event: K,
  ...[params, tick = state.tick]: EventParams[K] extends None
    ? [params?: None, tick?: number]
    : [params: EventParams[K], tick?: number]
): void {
  state.events.push({ tick, event, area: EVENT_AREAS[event], ...(params ? { params } : {}) } as GameEvent);
}
