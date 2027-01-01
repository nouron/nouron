// Shapes of GET /api/v1/colony (ColonyController::data) and the action responses.
import type { ApRow } from '#lib/components/ApUpgradeButton.svelte';
import type { Gains } from '#lib/components/EntityInfo.svelte';

export type Find = {
	res: 'RG' | 'CO';
	left: number;
	total: number;
	false?: boolean;
	action?: {
		action: 'self_salvage' | 'flight' | string;
		reason?: string;
		text?: string;
		yield?: { total: number };
		bay?: number;
		costs?: { ap_cost: number; organika: number };
	} | null;
};

export type Tile = {
	q: number;
	r: number;
	ring: number;
	tile_type: string;
	is_explored: boolean;
	is_colony_zone: boolean;
	is_deep_scanned: boolean;
	has_signal?: boolean;
	next_zone?: boolean;
	event_type?: string | null;
	resource_amount: number;
	resource_max: number;
	regolith_remaining?: number;
	regolith_max?: number;
	/** What the harvester on it brings with the next Sol. */
	regolith_per_sol?: number;
	sols_remaining?: number | null;
	find?: Find | null;
	[k: string]: unknown;
};

export type Building = ApRow & Gains & {
	building_id: number;
	instance_id: number;
	building_key: string;
	label: string;
	level: number;
	max_level: number | null;
	status_points: number;
	max_status_points: number | null;
	tile_x: number | null;
	tile_y: number | null;
	image_slug: string | null;
	description: string | null;
	required_list: string[];
	workplaces: number;
	in_transit: boolean;
	levelup_cost: number;
	first_level_prepaid: boolean;
	// Next repair click: status points it restores (repair_sp) and the Regolith it costs (repair_cost).
	repair_cost: number;
	repair_sp: number;
	tier_label: string | null;
	[k: string]: unknown;
};

export type ColonyData = {
	tiles: Tile[];
	buildings: Building[];
	ccLevel: number;
	buildingCcLevelOffset: number;
	ccGateTemplate: string;
	ccBuildingId: number;
	buildingCatalog: Record<string, { label: string }>;
	apAvailable: number;
	regolith: number;
	werkstoffe: number;
	organika: number;
	freeSupply: number;
	merchantVisit: unknown;
	supplyCapFull: boolean;
	findTotal: number;
	exploreCostPerRing: Record<string, number>;
	exploreCostDefault: number;
	tileYields: Record<string, number>;
	repairDisplayThreshold: number;
	damagedThresholdPct: number;
	criticalThresholdPct: number;
	// 0 while the first free scan of the Sol is open (Uplink-Station).
	deepScanAp: number;
	// Cartography's free exploration of the Sol is still open: exploring costs 0 AP.
	freeExploreToday: boolean;
	// AP of the next building repair: 0 while Aldra's help lasts.
	repairAp: number;
	relocateApPerHex: number;
	[k: string]: unknown;
};

/** Action responses: { ok, error?, message? } plus whatever the action returns. */
export type ActionResult = {
	ok: boolean;
	error?: string;
	message?: string;
	tile?: Tile;
	tiles?: Tile[];
	building?: Building;
	apAvailable?: number;
	regolith?: number;
	werkstoffe?: number;
	organika?: number;
	freeSupply?: number;
	repairAp?: number;
	activeHint?: unknown;
	completed?: boolean;
	leveled_up?: boolean;
	ap_cap?: Building['ap_cap'];
	cap?: number;
	cost?: Record<string, number>;
	showHarvesterMoveTip?: boolean;
	completion_popup?: { title: string; text: string } | null;
	nav_unlocked?: boolean;
	tile_released?: boolean;
	construction_cancelled?: boolean;
	[k: string]: unknown;
};

/** GET /api/v1/colony/buildings/available — one entry per building the build menu offers. */
export type AvailableBuilding = {
	is_path?: boolean;
	building_id: number;
	key: string;
	ap_for_levelup: number;
	supply_cost?: number;
	colonists_gain?: number;
	build_cost?: Record<string, number> | null;
	placement_cost?: Record<string, number> | null;
	first_level_regolith?: number;
	locked?: boolean;
	locked_reason?: string | null;
	[k: string]: unknown;
};
