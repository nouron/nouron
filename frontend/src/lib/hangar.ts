// Shapes of GET /hangar and what the ship card, its dialogs and the hangar page share.
import type { ApRow } from '#lib/components/ApUpgradeButton.svelte';
import type { Gains } from '#lib/components/EntityInfo.svelte';
import { api } from '#lib/stores/api.ts';
import { t } from '#lib/i18n.ts';

export type Readiness = { ready: boolean; wear: number; sp_after: number; repair_ap: number };
export type Ship = Gains & {
	description?: string;
	/** How it brings a find home. */
	salvage?: string | null;
	required_list?: string[];
	ship_id: number;
	name: string;
	level: number;
	ship_state: 'docked' | 'building' | 'dispatched';
	status_points: number;
	deliver_at_tick?: number | null;
	inactive?: boolean;
	inactive_reason?: string | null;
	active_mission?: { mission_name: string; return_tick: number } | null;
	readiness?: Record<string, Readiness>;
};
export type Slot = { bay: number; open: boolean; required_level?: number; ship: Ship | null };
export type Pending = { id: number; name: string; expires_at_tick?: number | null; pending_until_tick?: number | null };
export type Target = {
	q?: number;
	r?: number;
	ring?: number;
	research_id?: number;
	label?: string;
	level?: number;
	/** Amount each ship brings home from this find. */
	carry?: Record<string, number>;
	/** What the find holds. */
	res?: 'RG' | 'CO';
};
export type Mission = {
	key: string;
	name: string;
	desc: string;
	ships: string[];
	family?: string | null;
	family_name?: string;
	family_level?: number;
	family_scales?: boolean;
	ap_cost: number;
	organika: number;
	duration: number;
	at_once?: string[];
	sol_distance?: number;
	target_type?: 'knowledge' | 'find_tile' | 'tile' | null;
	targets?: Target[];
	roll?: boolean;
	difficulty_options?: { key: string; label: string; chance_pct: number; reward_label: string }[];
	availability: 'ok' | 'missing_knowledge' | 'missing_target' | 'missing_ap' | 'missing_organika';
	gate?: { knowledge_label: string; required_level: number } | null;
	ap_available: number;
	organika_available: number;
};
export type Family = ApRow & {
	key: string;
	name: string;
	level: number;
	level_cap: number;
	locked_until: number | null;
	lock_reason: string | null;
	gains: Gains;
	missions: string[];
};
export type HangarData = {
	slots: Slot[];
	pendingShips: Pending[];
	shipTypes: { id: number; name: string }[];
	hasPilot: boolean;
	shipCosts: Record<string, { cost: number; delivery_ticks: number; max_consul_ap?: number }>;
	consulApDiscount: number;
	creditDueWithRate: boolean;
	canUseNexusCredit: boolean;
	/** Sols without credit after a refused request. */
	creditBlockedSols: number;
	/** Trust a ship on credit costs until the run ends. */
	creditTrust: number;
	/** A ship on credit would end the run with the next Sol. */
	creditTrustRisk: boolean;
	debtLimit: number;
	/** Debt still possible before the run ends. */
	debtRoom: number;
	hasAktivierterKonsul: boolean;
	verfuegbareVerhandlungsAP: number;
	firstVisit: boolean;
	missionCatalog: Mission[];
	hangarMaxLevel: number;
	/** Broken: nothing starts until it is repaired in the colony. */
	broken: boolean;
	maxShipStatus: number;
	damagedThresholdPct: number;
	criticalThresholdPct: number;
	trainingFamilies: Family[];
	yieldPerLevelPct: number;
	trainingMaxLevel: number;
	trainingBuildingGate: Record<string, number>;
};
export type Result = { ok: boolean; message?: string; error?: string; [k: string]: unknown };

// Ship id → config key in the mission catalog / required hangar level (mirror of HangarService).
export const SHIP_KEY: Record<number, string> = { 85: 'drone', 47: 'freighter', 37: 'corvette' };
export const REQUIRED_LEVEL: Record<number, number> = { 85: 1, 47: 2, 37: 3 };
const SHIP_LABEL: Record<string, string> = {
	ship_corvette: 'colony.hangar_ship_corvette',
	ship_freighter: 'colony.hangar_ship_freighter',
	ship_drone: 'colony.hangar_ship_drone'
};

export const shipLabel = (name: string) => (SHIP_LABEL[name] ? t(SHIP_LABEL[name]) : name);
export const bayLabel = (bay: number) => (bay === 0 ? t('colony.hangar_apron') : t('colony.hangar_bay', { n: bay }));
export const freeBays = (d: HangarData) => d.slots.filter((s) => s.open && s.bay > 0 && !s.ship);
export const fail = (res: Result) => res.message ?? res.error ?? t('colony.network_error');
export const post = (path: string, body: object = {}): Promise<Result> =>
	api<Result>(path, { method: 'POST', body, allowError: true }).catch(() => ({ ok: false, message: t('colony.network_error') }));
