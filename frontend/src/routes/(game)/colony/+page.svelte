<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	import InfoSheet from '#lib/components/InfoSheet.svelte';
	import Res from '#lib/components/Res.svelte';
	// Colony hex view. The SVG renderer
	// lives in lib/js/colony-hexgrid.js.
	import '#lib/styles/colony-shared.css';
	import '#lib/styles/colony-view.css';
	import '#lib/styles/resources.css';
	import '#lib/js/colony-hexgrid.js';

	import { backCloses } from '#lib/backCloses.svelte.ts';
	import { dialogOut } from '#lib/cardMotion.ts';
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { refreshShell, setAp, setHint, shell, type Shell } from '#lib/stores/shell.ts';
	import { t } from '#lib/i18n.ts';
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import { showToast } from '#lib/stores/toast.ts';
	import { cardTitle } from '#lib/cardTitle.ts';
	import Typed from '#lib/components/Typed.svelte';
	import FindAction from './FindAction.svelte';
	import TileTerrain from './TileTerrain.svelte';
	import BuildingCard, { conditionTone, isPlaced, post } from '#lib/components/BuildingCard.svelte';
	import CompletionPopup from '#lib/components/CompletionPopup.svelte';
	import type { ActionResult, AvailableBuilding, Building, ColonyData, Tile } from '#lib/colony.ts';

	// Legacy global from public/js/colony-hexgrid.js (framework-free, set on window).
	const hex = (
		window as unknown as {
			NouronHexGrid: {
				initHexGrid(el: HTMLElement, tiles: Tile[], opts: object): void;
				isBuildableTile(tile: Tile): boolean;
				BUILDING_ABBR: Record<string, string>;
			};
		}
	).NouronHexGrid;

	let data = $state<ColonyData | null>(null);
	let loadError = $state('');
	let selectedTile = $state<Tile | null>(null);
	let sheetOpen = $state(false);
	let gridEl = $state<HTMLElement>();
	let dotsEl = $state<HTMLElement>();
	let legendOpen = $state(false);
	let eventDiscovery = $state<Tile | null>(null);
	// Tutorial popup when a milestone building is finished (B4).
	let completionPopup = $state<{ title: string; text: string } | null>(null);
	let busy = $state(false);
	// Build mode (pick a building, then a tile) and Harvester relocation mode.
	let buildMode = $state(false);
	let pendingBuilding = $state<AvailableBuilding | null>(null);
	let availableBuildings = $state<AvailableBuilding[]>([]);
	let buildTargetTile = $state<Tile | null>(null);
	let harvesterMoveMode = $state(false);

	backCloses(() => harvesterMoveMode, () => cancelHarvesterMove());

	// Plain (non-reactive) renderer bookkeeping.
	const polygons = new Map<string, SVGPolygonElement & { _defaultStroke?: string; _defaultStrokeW?: string }>();
	const positions = new Map<string, { cx: number; cy: number }>();
	const panState = { x: 0, y: 0 };

	const key = (tile: { q: number; r: number }) => `${tile.q},${tile.r}`;
	const apAvailable = $derived($shell?.colony_ap ?? data?.apAvailable ?? 0);

	function buildingForTile(tile: Tile | null): Building | null {
		if (!tile || !data) return null;
		const d = data;
		if (tile.q === 0 && tile.r === 0) return d.buildings.find((b) => b.building_id === d.ccBuildingId) ?? null;
		return d.buildings.find((b) => b.tile_x === tile.q && b.tile_y === tile.r) ?? null;
	}
	const selectedBuilding = $derived(buildingForTile(selectedTile));

	const buildingLabel = (k: string) => data?.buildingCatalog?.[k]?.label ?? k;
	// Regolith tiles are `regolith_y{yield}_d{deposit}` (data/config/game.ts): short name as heading, levels as detail.
	function tileTypeName(type: string, detail = false) {
		const m = /^regolith_y(\d)_d(\d)$/.exec(type);
		if (!m) return type.startsWith('terrain_') ? t(`colony.terrain_name_${type}`) : type;
		if (!detail) return t('colony.regolith_tile');
		return t('colony.regolith_tile_detail', {
			yield: t(`colony.regolith_yield_${m[1]}`),
			deposit: t(`colony.regolith_deposit_${m[2]}`)
		});
	}
	function tileHeading(tile: Tile) {
		if (tile.q === 0 && tile.r === 0) return t('techtree.building_commandCenter');
		if (!tile.is_explored) return t('colony.tile_unknown');
		return tileTypeName(tile.tile_type);
	}
	function eventTypeName(type: string) {
		return ['find_small', 'find_medium', 'find_large', 'find_crate', 'find_false'].includes(type)
			? t(`colony.${type}`)
			: t('colony.event_unknown');
	}
	const eventDescription = (type: string) =>
		['find_small', 'find_medium', 'find_large', 'find_crate'].includes(type) ? t(`colony.${type}_desc`) : '';

	// Ring-staggered explore cost (raw config, see the ponytail note in colony-hexgrid.js).
	const exploreCostFor = (tile: Tile) =>
		data?.freeExploreToday ? 0 : (data?.exploreCostPerRing[tile.ring] ?? data?.exploreCostDefault ?? 1);

	// Find-card flight button: the flight's own costs must be payable (else the server refuses).
	function flightShortfall(tile: Tile): string | null {
		const costs = tile.find?.action?.costs;
		if (!costs || !data) return null;
		if (costs.ap_cost > apAvailable)
			return t('missions.gate_nav_ap_hint', { available: apAvailable, required: costs.ap_cost });
		if (costs.organika > data.organika)
			return t('missions.gate_organika_hint', { available: data.organika, required: costs.organika });
		return null;
	}

	// ── Grid ────────────────────────────────────────────────────────────────

	function redrawGrid() {
		if (!data || !gridEl) return;
		positions.clear();
		hex.initHexGrid(gridEl, data.tiles, {
			dotsEl,
			onSelect: (tile: Tile) => onTileClick(tile),
			onHarvesterMoveConfirm: (tile: Tile) => moveHarvester(tile),
			polygonMap: polygons,
			positionMap: positions,
			buildings: data.buildings,
			buildMode,
			pendingBuilding,
			activeHint: $shell?.active_hint ?? null,
			harvesterMoveMode,
			harvesterBuilding: harvesterMoveMode ? harvesterBuilding() : null,
			tileYields: data.tileYields,
			tileTextureBase: `/img/tiles`,
			iconBase: `/img/icons`,
			buildingImageBase: `/img/buildings/map`,
			repairDisplayThreshold: data.repairDisplayThreshold,
			damagedThresholdPct: data.damagedThresholdPct,
			criticalThresholdPct: data.criticalThresholdPct,
			conditionTone: (b: Building | null) => conditionTone(b, data),
			relocateApPerHex: data.relocateApPerHex,
			siteMarkerTooltip: t('colony.site_marker_tooltip'),
			colonistsTooltip: t('colony.map_colonists'),
			panState
		});
		if (selectedTile) highlight(selectedTile);
	}

	function highlight(tile: Tile) {
		const cur = polygons.get(key(tile));
		cur?.setAttribute('stroke', '#8b0000');
		cur?.setAttribute('stroke-width', '3');
	}

	function onTileClick(tile: Tile) {
		// Move mode: a click only selects (the renderer shows the preview arrow); pressing
		// and holding a valid target does the move. Invalid targets still get feedback.
		if (harvesterMoveMode) {
			if (!isHarvesterTarget(tile)) showToast(t('colony.harvester_move_invalid_target'), 'info');
			return;
		}
		if (buildMode && pendingBuilding) {
			if (hex.isBuildableTile(tile) && !buildingForTile(tile)) placeBuilding(tile);
			else sheetOpen = true; // build menu (with Cancel) instead of a silent no-op
			return;
		}
		// A free, buildable tile opens the build menu straight away (saves a click).
		selectTile(tile);
		if (hex.isBuildableTile(tile) && !buildingForTile(tile)) startBuildForTile(tile);
		else if (buildMode) cancelBuildMode();
	}

	/** The sheet shows a building's card, which brings its own frame. */
	const cardOpen = $derived(!!selectedBuilding && !buildMode);

	// Sheet header: the mode wins, else the building (with tier) or the tile heading.
	function sheetTitle(tile: Tile | null, b: Building | null, building: boolean) {
		if (building) return t('colony.build_mode_title');
		if (!tile) return '';
		if (!b) return tileHeading(tile);
		return cardTitle(buildingLabel(b.building_key), b.level, b.tier_label);
	}

	// Sheet without content (tile vanished, nothing selected) closes itself.
	$effect(() => {
		if (sheetOpen && !selectedTile && !buildMode) sheetOpen = false;
	});

	function selectTile(tile: Tile) {
		if (selectedTile) {
			const prev = polygons.get(key(selectedTile));
			prev?.setAttribute('stroke', prev._defaultStroke ?? '#555');
			prev?.setAttribute('stroke-width', prev._defaultStrokeW ?? '1.5');
		}
		selectedTile = tile;
		highlight(tile);
		if (!harvesterMoveMode) sheetOpen = true;
	}

	const isCc = (b: Building) => b.building_id === data?.ccBuildingId;

	// Deep link ?building=ID&instance=N (techtree card, building chips) and the instance tabs: select that
	// instance's tile and pan to it when it lies outside the visible viewBox.
	function selectBuildingInstance(buildingId: number, instanceId: number | null) {
		if (!data) return;
		const d = data;
		const b =
			instanceId === null
				? d.buildings
						.filter((x) => x.building_id === buildingId && isPlaced(x, d))
						.sort((x, y) => x.instance_id - y.instance_id)[0]
				: d.buildings.find((x) => x.building_id === buildingId && x.instance_id === instanceId);
		if (!b || !isPlaced(b, d)) return;
		const tile = d.tiles.find((x) => (isCc(b) ? x.q === 0 && x.r === 0 : x.q === b.tile_x && x.r === b.tile_y));
		if (!tile) return;
		const svg = gridEl?.querySelector('svg');
		const pos = positions.get(key(tile));
		if (svg && pos) {
			const vb = svg.viewBox.baseVal;
			const m = 40;
			const inside =
				pos.cx >= vb.x + m && pos.cx <= vb.x + vb.width - m && pos.cy >= vb.y + m && pos.cy <= vb.y + vb.height - m;
			if (!inside) {
				panState.x = pos.cx - vb.width / 2;
				panState.y = pos.cy - vb.height / 2;
				redrawGrid();
			}
		}
		selectTile(tile);
	}

	// ── Actions ─────────────────────────────────────────────────────────────

	async function act(path: string, body: object): Promise<ActionResult> {
		busy = true;
		const res = await post(path, body);
		busy = false;
		return res;
	}

	/** Merge an action response into local state, then resync the header (AP, resources, hint). */
	async function apply(res: ActionResult) {
		if (!data) return;
		const d = data;
		if (res.tiles) d.tiles = res.tiles;
		if (res.tile) {
			const i = d.tiles.findIndex((x) => x.q === res.tile!.q && x.r === res.tile!.r);
			if (i !== -1) d.tiles[i] = res.tile;
		}
		if (res.building) {
			const b = res.building;
			const i = d.buildings.findIndex((x) => x.building_id === b.building_id && x.instance_id === b.instance_id);
			if (i !== -1) d.buildings[i] = b;
			else d.buildings.push(b);
		}
		for (const k of ['regolith', 'werkstoffe', 'organika', 'freeSupply', 'repairAp'] as const) {
			if (res[k] !== undefined) d[k] = res[k];
		}
		if (res.apAvailable !== undefined) setAp(res.apAvailable);
		if ('activeHint' in res) setHint(res.activeHint as Shell['active_hint']);
		if (selectedTile) selectedTile = d.tiles.find((x) => x.q === selectedTile!.q && x.r === selectedTile!.r) ?? null;
		await tick();
		redrawGrid();
		refreshShell();
	}

	/** What the building card did: level, condition or teardown. */
	async function applyCard(res: ActionResult) {
		await apply(res);
		if (res.leveled_up && res.completion_popup) completionPopup = res.completion_popup;
		if (res.showHarvesterMoveTip) showToast(t('colony.onboarding_trigger_harvester_move'), 'info');
	}

	const fail = (res: ActionResult) => showToast(res.message ?? res.error ?? '', 'error');

	async function explore(tile: Tile) {
		const pos = positions.get(key(tile));
		const wasFree = !!data?.freeExploreToday;
		const res = await act('/colony/tile/explore', { q: tile.q, r: tile.r });
		if (!res.ok) return fail(res);
		await apply(res);
		// A free exploration is used up; the response does not say whether another one is left (Kartografie, Lenn's route).
		if (wasFree) {
			const fresh = await api<ColonyData>('/colony').catch(() => null);
			if (data) data.freeExploreToday = fresh?.freeExploreToday ?? false;
		}
		await tick();
		pulseRing(pos);
	}

	async function deepScan(tile: Tile) {
		const wasFree = data?.deepScanAp === 0;
		const res = await act('/colony/tile/deep-scan', { q: tile.q, r: tile.r });
		if (!res.ok) return fail(res);
		await apply(res);
		// The free scan is used up: the response carries no price, so read the new one.
		if (wasFree) {
			const fresh = await api<ColonyData>('/colony').catch(() => null);
			if (fresh && data) {
				data.deepScanAp = fresh.deepScanAp;
				data.freeExploreToday = fresh.freeExploreToday;
			}
		}
		if (res.tile?.event_type) eventDiscovery = res.tile;
	}

	async function salvage(tile: Tile) {
		const brought = { amount: tile.find?.action?.yield?.total ?? 0, res: tile.find?.res ?? 'RG' };
		const res = await act('/colony/tile/salvage', { q: tile.q, r: tile.r });
		if (!res.ok) return fail(res);
		await apply(res);
		showToast(t('colony.find_salvage_ordered', brought), 'info');
	}

	// T30 §13.4: the find card's flight button dispatches the ship findAction() chose.
	async function findFlight(tile: Tile) {
		const action = tile.find?.action;
		if (!action || action.action !== 'flight') return;
		const res = await act(`/colony/hangar/${action.bay}/dispatch`, {
			mission_key: 'mission_find_salvage',
			difficulty: 'normal',
			target: { q: tile.q, r: tile.r }
		});
		if (!res.ok) return fail(res);
		await apply(res);
		if (action.reason === 'drone') showToast(t('colony.find_salvaged', { amount: action.yield?.total ?? 0, res: tile.find?.res ?? 'RG' }), 'info');
	}

	// ── Build mode ──────────────────────────────────────────────────────────

	async function loadAvailable() {
		const res = await api<{ buildings?: AvailableBuilding[] }>('/colony/buildings/available').catch(() => ({
			buildings: []
		}));
		// Path buildings (Labor, Hangar, Cantina) first: the choice that shapes the run.
		availableBuildings = [...(res.buildings ?? [])].sort((a, b) => +!!b.is_path - +!!a.is_path);
	}

	async function redrawSoon() {
		await tick();
		redrawGrid();
	}

	async function startBuildForTile(tile: Tile) {
		await loadAvailable();
		buildTargetTile = tile;
		buildMode = true;
		harvesterMoveMode = false;
		selectedTile = tile;
		redrawSoon();
	}

	function cancelBuildMode() {
		buildMode = false;
		pendingBuilding = null;
		buildTargetTile = null;
		redrawSoon();
	}

	function selectPendingBuilding(b: AvailableBuilding) {
		pendingBuilding = pendingBuilding?.building_id === b.building_id ? null : b;
		if (pendingBuilding && buildTargetTile) placeBuilding(buildTargetTile);
		else redrawSoon();
	}

	// One entry per missing build requirement (T43-C8); server gates arrive as locked_reason.
	function buildMissingReasons(b: AvailableBuilding) {
		if (!data) return [];
		const cost = b.placement_cost ?? b.build_cost;
		const out: { kind: string; text: string }[] = [];
		if (b.locked_reason) out.push({ kind: 'locked', text: b.locked_reason });
		if (apAvailable < 1) out.push({ kind: 'ap', text: t('colony.reason_ap') });
		if ((b.supply_cost ?? 0) > data.freeSupply) out.push({ kind: 'colonists', text: t('colony.reason_colonists') });
		if ((cost?.[3] ?? 0) > data.regolith) out.push({ kind: 'regolith', text: t('colony.reason_regolith') });
		if ((cost?.[4] ?? 0) > data.werkstoffe) out.push({ kind: 'werkstoffe', text: t('colony.reason_werkstoffe') });
		return out;
	}
	// Placing costs 1 AP plus the full placement cost and colonists — all must clear up front.
	const canPlaceBuilding = (b: AvailableBuilding) => !b.locked && buildMissingReasons(b).length === 0;

	async function placeBuilding(tile: Tile) {
		if (!pendingBuilding) return;
		const res = await act('/colony/building/place', { building_id: pendingBuilding.building_id, q: tile.q, r: tile.r });
		if (!res.ok) return fail(res);
		buildMode = false;
		pendingBuilding = null;
		buildTargetTile = null;
		selectedTile = tile;
		sheetOpen = false; // placed: back to the map, the tile stays highlighted
		await apply(res);
	}

	const sites = $derived(data?.buildings.filter((b) => b.level === 0 && b.tile_x !== null) ?? []);
	const buildingName = (k: string) => data?.buildingCatalog[k]?.label ?? k;

	// ── Harvester relocation ────────────────────────────────────────────────

	const isHarvesterTarget = (tile: Tile) =>
		tile.is_explored &&
		tile.tile_type.startsWith('regolith_') &&
		!data?.buildings.some((b) => b.tile_x === tile.q && b.tile_y === tile.r);

	function harvesterBuilding(): Building | null {
		return data?.buildings.find((b) => b.building_key === 'building_harvester') ?? null;
	}

	// The first Harvester can be relocated straight from a valid target tile.
	const movableHarvester = () =>
		data?.buildings.find(
			(b) =>
				b.building_key === 'building_harvester' &&
				(b.instance_id ?? 1) === 1 &&
				b.level > 0 &&
				b.tile_x !== null &&
				!b.in_transit
		) ?? null;
	const canMoveHarvesterHere = (tile: Tile) => movableHarvester() !== null && isHarvesterTarget(tile);
	const hexDistance = (q1: number, r1: number, q2: number, r2: number) =>
		Math.max(Math.abs(q1 - q2), Math.abs(r1 - r2), Math.abs(q1 - q2 + r1 - r2));
	function harvesterMoveCostTo(tile: Tile) {
		const hv = movableHarvester();
		if (!hv || hv.tile_x === null || hv.tile_y === null) return 0;
		return Math.max(1, hexDistance(hv.tile_x, hv.tile_y, tile.q, tile.r) * (data?.relocateApPerHex ?? 2));
	}

	function startHarvesterMove() {
		harvesterMoveMode = true;
		buildMode = false;
		pendingBuilding = null;
		selectedTile = null;
		sheetOpen = false; // pick the target on the map; a floating Cancel button stays reachable
		showToast(data?.tiles.some(isHarvesterTarget) ? t('colony.harvester_move_mode_hint') : t('colony.harvester_move_no_targets'), 'info');
		redrawSoon();
	}

	function cancelHarvesterMove() {
		harvesterMoveMode = false;
		redrawSoon();
	}

	async function moveHarvesterHere(tile: Tile) {
		if (movableHarvester()) await moveHarvester(tile);
	}

	async function moveHarvester(tile: Tile) {
		const hv = harvesterBuilding();
		if (!hv) return;
		const oldPos = hv.tile_x !== null ? positions.get(`${hv.tile_x},${hv.tile_y}`) : undefined;
		const newPos = positions.get(key(tile));
		const res = await act('/colony/building/place', {
			building_id: hv.building_id,
			q: tile.q,
			r: tile.r
		});
		if (!res.ok) return fail(res);
		harvesterMoveMode = false;
		selectedTile = tile;
		sheetOpen = false;
		if (oldPos && newPos) {
			animateHarvesterMove(oldPos, newPos);
			await new Promise((r) => setTimeout(r, 400));
		}
		await applyCard(res);
		await tick();
		pulseRing(newPos, '#f59e0b');
	}

	// Expanding ring on a tile (explore reveal, harvester arrival); CSS .tile-pulse in colony-view.css.
	function pulseRing(pos: { cx: number; cy: number } | undefined, color = '#8b0000') {
		const svg = gridEl?.querySelector('svg');
		if (!svg || !pos) return;
		const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		for (const [k, v] of Object.entries({
			cx: pos.cx,
			cy: pos.cy,
			r: 14,
			fill: 'none',
			stroke: color,
			'stroke-width': 3,
			'pointer-events': 'none',
			class: 'tile-pulse'
		}))
			ring.setAttribute(k, String(v));
		svg.appendChild(ring);
		setTimeout(() => ring.remove(), 700);
	}

	// Amber dot sliding old → new tile (CSS .hv-move-dot in colony-view.css).
	function animateHarvesterMove(from: { cx: number; cy: number }, to: { cx: number; cy: number }) {
		const svg = gridEl?.querySelector('svg');
		if (!svg) return;
		const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		for (const [k, v] of Object.entries({
			cx: from.cx,
			cy: from.cy,
			r: 10,
			fill: '#f59e0b',
			stroke: '#b45309',
			'stroke-width': 2,
			'pointer-events': 'none',
			class: 'hv-move-dot'
		}))
			dot.setAttribute(k, String(v));
		dot.style.setProperty('--dx', `${to.cx - from.cx}px`);
		dot.style.setProperty('--dy', `${to.cy - from.cy}px`);
		svg.appendChild(dot);
		setTimeout(() => dot.remove(), 450);
	}

	// ── Map legend ──────────────────────────────────────────────────────────

	const legend: [string, string][] = [
		['buildable', 'legend_buildable'],
		['explorefog', 'legend_explore_fog'],
		['regolith', 'legend_regolith'],
		['cc', 'legend_cc'],
		['hazard', 'legend_hazard'],
		['impassable', 'legend_impassable'],
		['event', 'legend_event'],
		['colonists', 'legend_colonists'],
		['soon', 'legend_soon_buildable'] // longest text: last, over the full width
	];
	const swatchText: Record<string, string> = { explorefog: '?', colonists: '2' };
	// Legend swatches show the same scene as the map tile, over the same fill colour.
	const swatchScene: Record<string, string> = {
		buildable: 'terrain_empty_2',
		soon: 'terrain_empty_3',
		explorefog: 'fog_2',
		regolith: 'regolith_normal',
		hazard: 'terrain_hazard',
		impassable: 'terrain_impassable'
	};

	// Labels on the map, explained in the legend: only the buildings that stand there.
	const mapBuildings = $derived([
		...new Set((data?.buildings ?? []).filter((b) => data && isPlaced(b, data)).map((b) => b.building_key))
	]);

	// The hint bar lives in the shell; redraw when it changes so the grid's hint highlight follows.
	let lastHint: unknown = undefined;
	$effect(() => {
		const h = $shell?.active_hint ?? null;
		if (lastHint !== undefined && JSON.stringify(h) !== JSON.stringify(lastHint)) redrawGrid();
		lastHint = h;
	});

	// Redraw when the canvas width crosses the renderer's mobile breakpoint (600px).
	let wasMobile: boolean | null = null;
	function onResize() {
		const mobile = (gridEl?.clientWidth ?? 0) < 600;
		if (wasMobile !== null && mobile !== wasMobile) redrawGrid();
		wasMobile = mobile;
	}

	onMount(() => {
		api<ColonyData>('/colony')
			.then(async (d) => {
				data = d;
				await tick();
				redrawGrid();
				onResize();
				const params = page.url.searchParams;
				// Deep link ?build=ID (techtree "Bauen"): open the build menu with that building picked.
				const buildId = parseInt(params.get('build') ?? '', 10);
				if (buildId) {
					await loadAvailable();
					const match = availableBuildings.find((b) => b.building_id === buildId);
					if (match && !match.locked) {
						buildMode = true;
						pendingBuilding = match;
						sheetOpen = true; // show the picked building and Cancel
						redrawSoon();
					} else showToast(t('colony.build_link_unavailable'), 'info');
				}
				const linked = parseInt(params.get('building') ?? '', 10);
				if (!buildId && linked) selectBuildingInstance(linked, parseInt(params.get('instance') ?? '', 10) || null);
			})
			.catch((e) => {
				if (!(e instanceof ApiError && e.status === 401)) loadError = String(e.message ?? e);
			});
		window.addEventListener('resize', onResize);
		return () => window.removeEventListener('resize', onResize);
	});
</script>

{#if loadError}
	<p class="error load-error" role="alert">{loadError}</p>
{/if}

<div class="hex-page" aria-busy={busy}>
	<div class="hex-layout">
		<div class="hex-canvas-wrap">
			{#if data?.merchantVisit}
				<a href="/cantina" class="merchant-notify merchant-notify--floating">
					🛸 {t('colony.merchant_in_system')}
				</a>
			{/if}

			<div class="hex-canvas" bind:this={gridEl} tabindex="-1"></div>

			<div class="map-foot">
				<div class="hex-dots" bind:this={dotsEl}></div>
				<button type="button" class="legend-btn" aria-label={t('colony.legend_open')} onclick={() => (legendOpen = true)}>
					<i class="bi bi-question-circle" aria-hidden="true"></i>
				</button>
			</div>
		</div>

		{#snippet scanButton(tile: Tile)}
			<button class="tile-action-btn" onclick={() => deepScan(tile)}>
				<span class="tile-action-btn__body">{t('colony.deep_scan')}</span>
				<span class="ap-chip ap-cost-chip ap-chip--nav" aria-hidden="true">{data?.deepScanAp} AP</span>
			</button>
		{/snippet}

		{#snippet panel()}
			{#if buildMode && data}
				{@const d = data}
				<div class="tile-panel-action-strip">
					<div class="tile-actions">
						<button class="tile-action-btn tile-action-btn--secondary" onclick={cancelBuildMode}
							>{t('colony.cancel')}</button
						>
					</div>
				</div>
				<div class="tile-panel-body">
					{#if buildTargetTile && selectedTile}
						<div class="build-target-tile">
							<p class="tile-panel-title__name">{tileHeading(buildTargetTile)}</p>
							<TileTerrain
								tile={selectedTile}
								{tileTypeName}
								{eventTypeName}
								{flightShortfall}
								onsalvage={salvage}
								onflight={findFlight}
							/>
						</div>
					{/if}
					<p class="build-mode-hint">
						{buildTargetTile ? t('colony.build_mode_hint_tile') : t('colony.build_mode_hint')}
					</p>

					{#if pendingBuilding}
						<p class="build-mode-selected">
							<ResText text={buildingName(pendingBuilding.key)} />
							&nbsp;&mdash; {t('colony.select_tile_hint')}
						</p>
					{/if}

					<!-- Placed but level 0: guide the player to click the tile. -->
					{#if sites.length}
						<div class="build-mode-inprogress">
							<p class="build-mode-inprogress-label">{t('colony.inprogress_label')}</p>
							<ul class="building-list">
								{#each sites as b (b.building_id + '-' + b.instance_id)}
									<li class="building-list-item building-list-item--inprogress">
										<span class="building-list-name"
											><ResText text={buildingName(b.building_key)} /></span
										>
										<span class="building-list-ap">{b.ap_spend} / {b.ap_for_levelup} AP</span>
									</li>
								{/each}
							</ul>
							<p class="build-mode-inprogress-hint">{t('colony.inprogress_hint')}</p>
						</div>
					{/if}

					{#if availableBuildings.length === 0}
						<p class="build-mode-empty">{t('colony.no_buildings')}</p>
					{/if}

					<ul class="building-list">
						{#each availableBuildings as b (b.building_id)}
							{@const ok = canPlaceBuilding(b)}
							{@const reasons = buildMissingReasons(b)}
							<!-- Missing resources/colonists are already marked on the cost chips; only gates and AP get a line. -->
							{@const shownReasons = reasons.filter((r) => r.kind === 'locked' || r.kind === 'ap')}
							{@const gated = reasons.some((r) => r.kind === 'locked')}
							{@const wk = (b.placement_cost ?? b.build_cost)?.[4] ?? 0}
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
							<li
								class="building-list-item"
								class:building-list-item--selected={pendingBuilding?.building_id === b.building_id}
								class:building-list-item--disabled={!ok}
								onclick={() => ok && selectPendingBuilding(b)}
							>
								{#if b.is_path}<span class="building-list-focus" title={t('colony.focus_tip')}>{t('colony.focus_' + b.key)}</span>{/if}
								<div class="building-list-row">
									<span class="building-list-name"
										><ResText text={buildingName(b.key)} /></span
									>
									<span class="building-list-row-right"
										><span class="building-list-ap">{b.ap_for_levelup} AP</span></span
									>
								</div>
								{#if !gated}
								<div class="building-list-row building-list-row--costs">
									{#if (b.supply_cost ?? 0) > 0}
										<Res plain
											res="Sup"
											amount={b.supply_cost ?? 0}
											class={(b.supply_cost ?? 0) > d.freeSupply ? 'building-list-chip--missing' : ''}
										/>
									{/if}
									{#if (b.colonists_gain ?? 0) > 0}
										<Res plain res="Sup" amount="+{b.colonists_gain ?? 0}" />
									{/if}
									<!-- Placement pays erect cost + level 1 in one go (T9): total, then the breakdown. -->
									{#if b.placement_cost?.[3]}
										<Res plain
											res="RG"
											amount={b.placement_cost[3]}
											class={b.placement_cost[3] > d.regolith ? 'building-list-chip--missing' : ''}
										/>
									{/if}
									<!-- Same cost source as buildMissingReasons(): a missing Werkstoffe amount turns this chip red (it had no marker, so a
									     building short on Werkstoffe looked disabled without any reason). -->
									{#if wk}
										<Res plain res="Co" amount={wk} class={wk > d.werkstoffe ? 'building-list-chip--missing' : ''} />
									{/if}
								</div>
								{/if}
								{#if shownReasons.length}
									<ul class="building-list-reasons">
										{#each shownReasons as r (r.kind)}
											<li class="building-list-reason building-list-reason--{r.kind}">
												{#if r.kind === 'locked'}<i class="bi bi-lock-fill" aria-hidden="true"></i>{/if}
												<ResText text={r.text} />
											</li>
										{/each}
									</ul>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{:else if selectedTile && data}
				{@const tile = selectedTile}
				{@const b = selectedBuilding}

				{#if b}
					<div class="flip-sheet">
					<BuildingCard
						{b}
						{data}
						{tile}
						oninstance={(id) => selectBuildingInstance(b.building_id, id)}
						onapply={applyCard}
					>
						{#snippet actions()}
							<FindAction {tile} {flightShortfall} onsalvage={salvage} onflight={findFlight} />
							{#if tile.has_signal && !tile.is_deep_scanned}
								{@render scanButton(tile)}
							{/if}
							{#if b.building_key === 'building_harvester' && b.level > 0 && !b.in_transit}
								<button class="tile-action-btn tile-action-btn--secondary" onclick={() => startHarvesterMove()}>
									<span class="tile-action-btn__body">{t('colony.harvester_move')}</span>
									<span class="ap-chip ap-cost-chip ap-chip--build" aria-hidden="true"
										>{t('colony.ap_per_tile', { n: data!.relocateApPerHex })}</span
									>
								</button>
							{/if}
						{/snippet}
					</BuildingCard>
					</div>
				{:else}
					<div class="tile-panel-action-strip">
						<div class="tile-actions">
							{#if !tile.is_explored}
								<button class="tile-action-btn" onclick={() => explore(tile)}>
									<span class="tile-action-btn__body">{t('colony.explore')}</span>
									<span class="ap-chip ap-cost-chip ap-chip--nav" aria-hidden="true">{exploreCostFor(tile)} AP</span>
								</button>
							{/if}
							{#if tile.has_signal && !tile.is_deep_scanned}
								{@render scanButton(tile)}
							{/if}
							{#if hex.isBuildableTile(tile)}
								<button class="tile-action-btn tile-action-btn--secondary" onclick={() => startBuildForTile(tile)}>
									<span class="tile-action-btn__body">{t('colony.build')}</span>
								</button>
							{/if}
							<!-- Relocate the first Harvester straight from a valid target tile. -->
							{#if canMoveHarvesterHere(tile)}
								<button class="tile-action-btn tile-action-btn--secondary" onclick={() => moveHarvesterHere(tile)}>
									<span class="tile-action-btn__body">{t('colony.harvester_move')}</span>
									<span class="ap-chip ap-cost-chip ap-chip--build" aria-hidden="true">{harvesterMoveCostTo(tile)} AP</span>
								</button>
							{/if}
						</div>
					</div>

					<div class="tile-panel-body">
						<TileTerrain {tile} {tileTypeName} {eventTypeName} {flightShortfall} onsalvage={salvage} onflight={findFlight} />
					</div>
				{/if}
			{/if}
		{/snippet}

		<MobileSheet
			open={sheetOpen}
			title={sheetTitle(selectedTile, selectedBuilding, buildMode)}
			onclose={() => (sheetOpen = false)}
			returnFocus={() => gridEl}
			bodyClass={cardOpen ? '' : 'tile-panel tile-panel--sheet'}
			card
			fit
			bottom={!cardOpen}
			bare={cardOpen}
			captioned={cardOpen}
		>
			{@render panel()}
		</MobileSheet>
	</div>
</div>

<MobileSheet open={legendOpen} title={t('colony.legend_title')} onclose={() => (legendOpen = false)} card fit bottom>
	<div class="legend-card">
		<ul class="hex-legend">
			{#each legend as [mod, label] (mod)}
				<li class="hex-legend__item">
					<span
						class="hex-legend__swatch hex-legend__swatch--{mod}"
						class:hex-legend__swatch--scene={swatchScene[mod]}
						style:background-image={swatchScene[mod] ? `url(/img/tiles/${swatchScene[mod]}.webp)` : undefined}
						aria-hidden="true"
						>{#if mod === 'soon'}<i class="bi bi-lock-fill"></i>{:else}{swatchText[mod] ?? ''}{/if}</span
					>
					<span>{t(`colony.${label}`)}</span>
				</li>
			{/each}
		</ul>
		<h3>{t('colony.legend_abbr_title')}</h3>
		<ul class="abbr-list">
			{#each mapBuildings as k (k)}
				<li><b>{hex.BUILDING_ABBR[k]}</b><span>{buildingLabel(k)}</span></li>
			{/each}
		</ul>
		<div class="card-actions">
			<div class="dialog-actions">
				<button type="button" onclick={() => (legendOpen = false)}>{t('colony.sheet_close')}</button>
			</div>
		</div>
	</div>
</MobileSheet>

{#if harvesterMoveMode && !sheetOpen}
	<button type="button" class="harvester-move-cancel" onclick={cancelHarvesterMove}>
		{t('colony.harvester_move_cancel_float')}
	</button>
{/if}

{#if eventDiscovery}
	{@const ev = eventDiscovery}
	<dialog
		class="sol-modal discovery-dialog"
		{@attach (el: HTMLDialogElement) => el.showModal()}
		onclose={() => (eventDiscovery = null)}
		out:dialogOut
	>
		<article>
			<header><h3>{t('colony.discovery_title')}</h3></header>
			<p class="discovery-event-name">{eventTypeName(ev.event_type ?? '')}</p>
			{#if eventDescription(ev.event_type ?? '')}
				<p class="discovery-event-desc"><Typed text={eventDescription(ev.event_type ?? '') ?? ''} names /></p>
			{/if}
			<footer class="dialog-actions"><button class="dialog-primary" onclick={() => (eventDiscovery = null)}>{t('colony.discovery_dismiss')}</button></footer>
		</article>
	</dialog>
{/if}

{#if data?.supplyCapFull}<InfoSheet screen="supply_full" ondismiss={() => data && (data.supplyCapFull = false)} />{/if}
<CompletionPopup popup={completionPopup} onclose={() => (completionPopup = null)} />

<style>
	.load-error {
		padding: var(--space-md);
	}
</style>
