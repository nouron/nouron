<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	// Techtree: canvas renderer in lib/js/techtree-canvas.js, styles in lib/styles/techtree-view.css.
	import '#lib/styles/techtree-view.css';
	import '#lib/styles/colony-shared.css';
	import '#lib/js/techtree-canvas.js';

	import { onMount, tick } from 'svelte';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { refreshShell, setAp, shell } from '#lib/stores/shell.ts';
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import EntityCard from '#lib/components/EntityCard.svelte';
	import type { Gains } from '#lib/components/EntityInfo.svelte';
	import AdvisorCard, { type Slot as AdvisorSlot, type Result as AdvisorResult } from '#lib/components/AdvisorCard.svelte';
	import { setHint, type Shell } from '#lib/stores/shell.ts';
	import { cardTitle } from '#lib/cardTitle.ts';
	import InfoSheet from '#lib/components/InfoSheet.svelte';
	import { showToast } from '#lib/stores/toast.ts';
	import BuildingCard, { isPlaced } from '../colony/BuildingCard.svelte';
	import CompletionPopup from '../colony/CompletionPopup.svelte';
	import type { ActionResult, Building, ColonyData } from '../colony/types.ts';
	import KnowledgeSteps from './KnowledgeSteps.svelte';
	import ApUpgradeButton from '#lib/components/ApUpgradeButton.svelte';
	import { t } from '#lib/i18n.ts';
	import { clickBatcher } from '#lib/js/clickBatch.ts';

	type TechType = 'building' | 'research' | 'ship' | 'personell';
	type ApCap = { cap: number; spent: number; remaining: number } | null;
	type Tech = Gains & {
		id: number;
		/** Knowledge only: its building stands and a level is still open (2026-11-26). */
		investable?: boolean;
		/** Without a lab: today's AP cap for this knowledge is used up. */
		cap_reached?: boolean;
		type: TechType;
		name: string;
		level: number;
		status: 'built' | 'available' | 'locked';
		grid_row: number;
		grid_col: number;
		req_cc: number | null;
		band: number;
		required_desc: string | null;
		required_list: string[];
		tier_label?: string | null;
		workplaces?: number;
		description: string | null;
		max_level: number | null;
		image_slug: string | null;
		is_instanced: boolean;
		is_path?: boolean;
		key?: string | null;
		max_instances: number | null;
		/** Placed ones. */
		instance_count: number;
		menu_buildable: boolean;
		acquire_hint: string | null;
		hangar_cap: number | null;
		ap_spend: number;
		ap_for_levelup: number;
		ap_available: number;
		ap_cap: ApCap;
		/** Progress of the next level as a step 1–3 (null: none yet), the word for it, and without a lab whether there is any. */
		rough_progress?: number | null;
		rough_progress_label?: string | null;
		bonus_progress?: boolean;
	};
	type Phases = Record<string, { cc_level: number; items: Tech[] }>;
	type Edge = Record<string, unknown>;
	type OrderResponse = {
		success: boolean;
		message?: string;
		leveled_up?: boolean;
		levelup_blocked_message?: string | null;
		tech?: Partial<Tech>;
		ap_available?: number;
		phases_update?: { phases: Record<string, { items: Partial<Tech>[] }>; edges: Edge[] };
	};
	type Canvas = {
		goToBand(band: number): void;
		select(key: string): void;
		clearSelection(): void;
		resize(): void;
		refresh(a?: null, edges?: Edge[]): void;
		focusNode(key: string, o: { bottom: number }): void;
	};

	// Legacy globals from public/js (framework-free, set on window).
	const w = window as unknown as {
		TechtreeCanvas: { create(opts: object): Canvas };
	};
	const LAB_ID = 31; // BuildingId::Sciencelab
	const CAT: Record<TechType, string> = { building: 'b', research: 'k', ship: 's', personell: 'a' };

	let page = $state<HTMLDivElement>();
	let stage = $state<HTMLDivElement>();
	let legendEl = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let dots = $state<HTMLDivElement>();

	let phases = $state<Phases>({});
	let edges: Edge[] = [];
	// Tiers T0..Tn = the Command-Center bands that hold at least one entry.
	let tiers = $state<number[]>([]);
	let tier = $state(0);
	let selected = $state<Tech | null>(null);
	const apAvailable = $derived($shell?.colony_ap ?? 0);
	let loadError = $state('');
	let firstVisit = $state(false);
	// Server flag: no Analytics Lab yet -> knowledge nodes carry only title and lock reason.
	let preview = $state(false);
	let tree: Canvas | null = null;

	const keyOf = (tech: Tech) => `${tech.type}-${tech.id}`;

	function flatItems(): Tech[] {
		return Object.keys(phases)
			.map(Number)
			.sort((a, b) => a - b)
			.flatMap((n) => phases[n].items);
	}

	/** Portraits as on the advisor screen; the other types are named after their key. */
	const PORTRAITS: Record<string, string> = {
		techs_engineer: 'construction_master_male',
		techs_scientist: 'analyst_female',
		techs_pilot: 'pilot_male',
		techs_trader: 'trader_female'
	};
	function pictureOf(tech: Tech) {
		const path =
			tech.type === 'building'
				? tech.image_slug && `buildings/${tech.image_slug}`
				: tech.type === 'personell'
					? tech.key && PORTRAITS[tech.key] && `advisors/${PORTRAITS[tech.key]}`
					: tech.type === 'ship'
						? tech.key?.replace(/^ship_/, 'ships/')
						: tech.key?.replace(/^knowledge_/, 'knowledge/');
		return path ? `/img/${path}.webp` : null;
	}

	function bandLabels() {
		return Object.fromEntries(
			Object.keys(phases).map((n) => [
				n,
				`T${n}`
			])
		);
	}

	// Preview knowledge carrying cantina bonus progress: rough word + cantina mark instead of numbers.
	const hasBonusProgress = (tech: Tech) =>
		preview && tech.type === 'research' && !!tech.bonus_progress && !!tech.rough_progress_label;
	const labNode = () => flatItems().find((it) => it.type === 'building' && it.id === LAB_ID);

	function focusLab() {
		const lab = labNode();
		if (lab) openDetail(lab);
	}

	function statusLabel(tech: Tech): string {
		if (hasBonusProgress(tech) && tech.status !== 'built') return tech.rough_progress_label!;
		const gate: Record<string, string> = {
			available: t('techtree.status_available'),
			locked: t('techtree.status_locked')
		};
		if (tech.type === 'personell') {
			return (
				{
					built: t('techtree.advisor_hired'),
					available: t('techtree.advisor_available'),
					locked: t('techtree.advisor_locked')
				}[tech.status] ?? tech.status
			);
		}
		if (tech.type === 'ship') {
			if (tech.status === 'built') return tech.level + (tech.hangar_cap ? ' / ' + tech.hangar_cap : '');
			return gate[tech.status] ?? tech.status;
		}
		if (tech.is_instanced) {
			if (tech.status !== 'built') return gate[tech.status] ?? tech.status;
			if (tech.max_level === 1)
				return tech.instance_count > 0 ? t('techtree.advisor_placed') : t('techtree.advisor_not_placed');
			return instanceCountLabel(tech);
		}
		if (tech.status === 'built')
			return tech.level > 0
				? t('techtree.level_label', { level: tech.level }) + (tech.max_level ? '/' + tech.max_level : '')
				: t('techtree.status_built');
		return gate[tech.status] ?? tech.status;
	}

	function instanceCountLabel(tech: Tech) {
		const placed = tech.instance_count;
		return tech.max_instances ? `${placed} / ${tech.max_instances}` : String(placed);
	}

	function hasInstanceRoom(tech: Tech) {
		const placed = tech.instance_count;
		if (!tech.is_instanced) return placed === 0;
		return tech.max_instances == null || placed < tech.max_instances;
	}

	const canBuildMore = (tech: Tech) => tech.menu_buildable !== false && hasInstanceRoom(tech);
	const acquireHint = (tech: Tech) =>
		tech.menu_buildable !== false || !tech.acquire_hint ? '' : hasInstanceRoom(tech) ? tech.acquire_hint : '';

	const colonyLink = (params: string) => `/colony?${params}`;

	// A placed building opens as the same card as in the colony, with its data from there.
	let colony = $state<ColonyData | null>(null);
	const loadColony = async () => (colony = await api<ColonyData>('/colony'));
	let completionPopup = $state<{ title: string; text: string } | null>(null);
	// The instance whose tab is open.
	let instanceId = $state<number | null>(null);
	function buildingOf(tech: Tech) {
		if (tech.type !== 'building' || !colony) return undefined;
		const d = colony;
		const placed = d.buildings.filter((b) => b.building_id === tech.id && isPlaced(b, d));
		return placed.find((b) => b.instance_id === instanceId) ?? placed.sort((a, b) => a.instance_id - b.instance_id)[0];
	}
	const building = $derived(selected ? buildingOf(selected) : undefined);
	const tileOf = (b: Building) => colony?.tiles.find((x) => x.q === b.tile_x && x.r === b.tile_y);
	async function applyBuilding(res: ActionResult) {
		if (res.apAvailable !== undefined) setAp(res.apAvailable);
		if ('activeHint' in res) setHint(res.activeHint as Shell['active_hint']);
		if (res.leveled_up && res.completion_popup) completionPopup = res.completion_popup;
		await loadTree();
		refreshShell();
	}
	function cardName(tech: Tech) {
		if (tech.type !== 'building') return tech.name;
		const shown = buildingOf(tech) ?? tech;
		return cardTitle(tech.name, shown.level, shown.tier_label ?? null);
	}

	// An advisor opens as the same card as on the advisor screen; its slot comes from there.
	let advisorSlots = $state<AdvisorSlot[]>([]);
	let juniorUpkeep = $state(10);
	$effect(() => {
		if (selected?.type !== 'personell') return;
		api<{ slots: AdvisorSlot[]; junior_upkeep: number }>('/advisors').then((d) => {
			advisorSlots = d.slots;
			juniorUpkeep = d.junior_upkeep;
		});
	});
	const advisorSlot = $derived(selected?.type === 'personell' ? advisorSlots.find((s) => s.personell_id === selected?.id) : undefined);
	function applyAdvisor(res: AdvisorResult) {
		if (res.slots) advisorSlots = res.slots;
		if (res.apAvailable !== undefined) setAp(res.apAvailable);
		if ('activeHint' in res) setHint(res.activeHint as Shell['active_hint']);
		refreshShell();
		void loadTree();
	}


	// Fixed bottom chrome (navigation + debug bar), published by the (game) layout.
	const bottomH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-bottom-h')) || 0;

	// Size the stage to the viewport below whatever sits above it.
	function fit() {
		if (!page || !stage) return;
		const top = Math.max(0, stage.getBoundingClientRect().top);
		stage.style.height = `${Math.max(320, Math.round(window.innerHeight - top - (legendEl?.offsetHeight ?? 0) - bottomH() - 2))}px`;
	}

	function onResize() {
		fit();
	}

	async function openDetail(tech: Tech, syncCanvas = true) {
		selected = tech;
		instanceId = null;
		const key = keyOf(tech);
		if (syncCanvas) tree?.select(key);
		await tick();
		tree?.resize();
		tree?.focusNode(key, { bottom: 0 });
	}

	async function closeDetail(syncCanvas = true) {
		selected = null;
		if (syncCanvas) tree?.clearSelection();
		await tick();
		tree?.resize();
	}

	function selectByKey(key: string | null) {
		if (!key) return closeDetail(false);
		const tech = flatItems().find((it) => keyOf(it) === key);
		if (tech) openDetail(tech, false);
	}


	// Invest AP; the server levels up by itself once the threshold is reached and
	// re-derives every node's gate status (phases_update), so the whole graph stays current.
	// Quick repeated clicks go out as one request with the AP count (clickBatcher).
	const investBatchers = new Map<number, () => void>();
	const latestTech = new Map<number, Tech>();
	function investAp(tech: Tech) {
		latestTech.set(tech.id, tech);
		let click = investBatchers.get(tech.id);
		if (!click) {
			click = clickBatcher((n) => sendInvest(latestTech.get(tech.id)!, n));
			investBatchers.set(tech.id, click);
		}
		click();
	}

	async function sendInvest(tech: Tech, ap: number) {
		const json = await api<OrderResponse>(`/techtree/research/${tech.id}/order`, {
			method: 'POST',
			body: { order: 'add', ap },
			allowError: true
		});
		if (!json.success) return showToast(json.message ?? t('techtree.toast_invest_failed'));

		if (json.tech) Object.assign(tech, json.tech);
		if (json.ap_available !== undefined) setAp(json.ap_available);
		if (json.phases_update) {
			for (const [n, update] of Object.entries(json.phases_update.phases)) {
				for (const u of update.items) {
					const item = phases[n]?.items.find((i) => i.id === u.id && i.type === u.type);
					if (item) Object.assign(item, u);
				}
			}
			edges = json.phases_update.edges;
		}
		tree?.refresh(null, json.phases_update?.edges);

		if (json.leveled_up) {
			void loadColony(); // knowledge can make building cheaper
			refreshShell(); // a new knowledge level takes supply: the header bar must follow
			showToast(t('techtree.toast_level_reached', { name: tech.name, level: tech.level }), 'info');
		} else if (json.levelup_blocked_message) showToast(json.levelup_blocked_message);
	}

	type TreeData = { phases: Phases; edges: Edge[]; first_visit: boolean; preview?: boolean };

	// Initial load builds the canvas; later loads (lab built/dismantled) merge into the existing
	// objects so selection and zoom survive.
	async function loadTree() {
		const [data] = await Promise.all([api<TreeData>('/techtree'), loadColony()]);
		for (const [n, phase] of Object.entries(data.phases)) for (const it of phase.items) it.band = Number(n);
		preview = data.preview === true;
		edges = data.edges ?? [];
		if (tree) {
			for (const [n, phase] of Object.entries(data.phases)) {
				for (const u of phase.items) {
					const item = phases[n]?.items.find((i) => i.id === u.id && i.type === u.type);
					if (item) Object.assign(item, u);
				}
			}
			tree.refresh(null, edges);
			return;
		}
		// Band = phase number; set above (writing state while rendering is not allowed).
		phases = data.phases;
		tiers = Object.keys(phases)
			.map(Number)
			.filter((n) => phases[n].items.length)
			.sort((a, b) => a - b);
		firstVisit = data.first_visit;
		await tick();
		fit();
		tree = w.TechtreeCanvas.create({
			root: page,
			stage,
			canvas,
			dots,
			items: flatItems().map((it) => ({
				key: keyOf(it),
				cat: CAT[it.type],
				band: it.band,
				col: it.grid_col,
				row: it.grid_row,
				ref: it
			})),
			edges,
			bandLabels: bandLabels(),
			labels: { columnN: t('techtree.column_n') },
			describe: (item: { ref: Tech & { pulse?: unknown } }) => ({
				label: item.ref.name,
				sub: statusLabel(item.ref),
				status: item.ref.status,
				pulse: item.ref.pulse,
				image: pictureOf(item.ref),
				mark: hasBonusProgress(item.ref),
				tag:
					(item.ref.req_cc ?? 0) > item.ref.band ? t('techtree.node_from_cc', { level: item.ref.req_cc! }) : ''
			}),
			onSelect: selectByKey,
			onBand: (band: number) => (tier = band)
		});
	}

	// Lab built (level >= 1) or dismantled while the page is open: reload the data.
	let lastLab: boolean | null = null;
	$effect(() => {
		const built = $shell?.sciencelab_built;
		if (built === undefined) return;
		if (lastLab !== null && lastLab !== built && tree) loadTree().catch(() => {});
		lastLab = built;
	});

	onMount(() => {
		onResize();
		window.addEventListener('resize', onResize);
		// The header grows and shrinks (resource bar wraps): keep the stage flush below it.
		const header = document.querySelector('.app-header');
		const ro = new ResizeObserver(() => fit());
		if (header) ro.observe(header);
		// The hint bar and other late-loading rows above the stage change the page height, not the header's.
		ro.observe(document.body);
		// The debug bar (admins only) mounts after its API call and changes height when its config opens.
		let debugEl: Element | null = null;
		const mo = new MutationObserver(() => {
			const el = document.querySelector('.debug');
			if (el === debugEl) return;
			if (debugEl) ro.unobserve(debugEl);
			debugEl = el;
			if (el) ro.observe(el);
			fit();
		});
		mo.observe(document.body, { childList: true, subtree: true });

		loadTree()
			.catch((e) => {
				if (e instanceof ApiError && e.status === 409) loadError = e.message;
				else if (!(e instanceof ApiError && e.status === 401)) loadError = String(e.message ?? e);
			});

		return () => {
			window.removeEventListener('resize', onResize);
			ro.disconnect();
			mo.disconnect();
		};
	});
</script>

<svelte:head><title>{t('colony.nav_techtree')} – Nouron</title></svelte:head>

{#if firstVisit}<InfoSheet screen="techtree" ondismiss={() => (firstVisit = false)} />{/if}

{#snippet buildLink(tech: Tech, label: string)}
	<a href={colonyLink(`build=${tech.id}`)} class="btn-link tile-action-btn tile-action-btn--secondary">{t(label)} &rarr;</a>
{/snippet}

{#snippet detail(tech: Tech)}
		{@const buildable = tech.type === 'building' && tech.status !== 'locked' && canBuildMore(tech)}
		{@const open = tech.type === 'research' && tech.status !== 'locked' && (preview ? !!tech.investable : tech.ap_for_levelup > 0)}
		<div class="detail-inner">
			{#snippet count()}
				{#if tech.level > 0}
					<div>
						<dt>{t('techtree.detail_count')}</dt>
						<dd>{tech.level}{tech.hangar_cap ? ' / ' + tech.hangar_cap : ''}</dd>
					</div>
				{/if}
			{/snippet}
			<EntityCard
				kind={tech.type === 'personell' ? 'building' : tech.type}
				picture={pictureOf(tech)}
				title={cardName(tech)}
				description={tech.description}
				required={tech.required_list ?? []}
				colonists={tech.workplaces ?? 0}
				level={tech.type === 'ship' ? null : tech.level}
				maxLevel={tech.max_level}
				gains={tech}
				words={tech.type === 'ship' ? { once: t('techtree.detail_ship_facts'), opened: t('techtree.detail_ship_missions') } : {}}
				rows={tech.type === 'ship' ? count : undefined}
			/>

			<div class="detail-body">
				{#if tech.type === 'building'}
					{#if acquireHint(tech)}
						<p class="detail-ap-hint"><ResText text={acquireHint(tech) ?? ''} /></p>
					{/if}
				{:else if tech.type === 'research' && preview}
					{#if open || hasBonusProgress(tech)}
						<KnowledgeSteps level={tech.level} progress={tech.rough_progress ?? null}>
							<p><ResText text={t('techtree.preview_lab_adds')} /></p>
							{#if labNode()}<button type="button" class="preview-reason-link" onclick={focusLab}
									>{t('techtree.preview_to_lab')} &rarr;</button
								>{/if}
						</KnowledgeSteps>
					{/if}
				{:else if tech.type === 'research'}
					{#if open}
						<KnowledgeSteps level={tech.level} progress={tech.rough_progress ?? null}>
							<p class="knowledge-exact"><strong>{tech.ap_spend} / {tech.ap_for_levelup}</strong> AP</p>
							{#if tech.ap_cap}
								<p>{t('techtree.knowledge_ap_cap_today', { spent: tech.ap_cap.spent, cap: tech.ap_cap.cap })}</p>
							{/if}
							{#if apAvailable <= 0}<p>{t('techtree.hint_no_research_ap')}</p>{/if}
						</KnowledgeSteps>
					{/if}
				{/if}
			</div>

			{#if buildable || open}
				<div class="card-actions">
					{#if open && preview}
						<button type="button" class="tile-action-btn" disabled={apAvailable <= 0 || tech.cap_reached} onclick={() => investAp(tech)}>
							<span class="tile-action-btn__body">{t(tech.cap_reached ? 'colony.ap_cap_reached' : 'techtree.detail_ap_invest')}</span>
							{#if !tech.cap_reached}
								<span class="tile-action-btn__costs"><span class="ap-chip ap-cost-chip ap-chip--research">1 AP</span></span>
							{/if}
						</button>
					{:else if open}
						<ApUpgradeButton
							row={tech}
							capAtStart
							label={t('techtree.detail_ap_invest')}
							chip="research"
							blocked={apAvailable <= 0 || tech.ap_spend >= tech.ap_for_levelup}
							capTip=""
							onclick={() => investAp(tech)}
						/>
					{/if}
					{#if buildable}{@render buildLink(tech, 'techtree.detail_colony_link')}{/if}
				</div>
			{/if}
		</div>
{/snippet}

{#if loadError}
	<p class="error load-error" role="alert">{loadError}</p>
{/if}

<div class="techtree-page" bind:this={page}>
	<div class="techtree-stage" bind:this={stage}>
		<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role (same as Blade: focusable canvas, list below is the accessible path) -->
		<canvas class="techtree-canvas" bind:this={canvas} tabindex="0" role="img" aria-label={t('techtree.canvas_label')}
		></canvas>
		<div class="techtree-tabs" role="group">
			{#each tiers as n (n)}
				<button
					type="button"
					class="plain-tab"
					class:plain-tab--active={tier === n}
					aria-pressed={tier === n}
					onclick={() => tree?.goToBand(n)}>T{n}</button
				>
			{/each}
		</div>
		<div class="techtree-dots" bind:this={dots} hidden role="group" aria-label={t('techtree.columns_label')}></div>
	</div>

	<div class="techtree-legend" bind:this={legendEl} role="list" aria-label={t('techtree.legend_label')}>
		<span class="tt-leg" role="listitem"><span class="tt-sw tt-sw--b"></span>{t('techtree.legend_building')}</span>
		<span class="tt-leg" role="listitem"><span class="tt-sw tt-sw--k"></span>{t('techtree.legend_research')}</span>
		<span class="tt-leg" role="listitem"><span class="tt-sw tt-sw--s"></span>{t('techtree.legend_ship')}</span>
		<span class="tt-leg" role="listitem"><span class="tt-sw tt-sw--a"></span>{t('techtree.legend_advisor')}</span>
	</div>

	<!-- Text alternative to the canvas: keyboard / screen-reader way to open a node -->
	<ul class="tt-sr">
		{#each flatItems() as tech (keyOf(tech))}
			<li>
				<button type="button" onclick={() => openDetail(tech)}>
					{tech.name} ({t('techtree.type_' + tech.type)}, {statusLabel(tech)}){tech.required_desc
						? ' — ' + tech.required_desc
						: ''}
				</button>
			</li>
		{/each}
	</ul>

	<!-- Card sheet like the colony detail. One sheet for every type (swapping sheets would close the new one
	     through the history entry of the old one); an advisor brings its own card. -->
	<MobileSheet
		open={!!selected}
		title={selected ? cardName(selected) : ''}
		onclose={() => closeDetail()}
		returnFocus={() => canvas}
		bodyClass={selected?.type === 'personell' ? '' : 'tech-panel tech-panel--sheet'}
		card
		fit
		bare={selected?.type === 'personell'}
		captioned={selected?.type === 'personell' || !!selected}
	>
		{#if selected?.type === 'personell'}
			<!-- The frame stands before the advisor is loaded: the card's way in is measured on it. -->
			<div class="techtree-advisor-card">
				{#if advisorSlot}<AdvisorCard dataOnly slot={advisorSlot} {juniorUpkeep} onapply={applyAdvisor} />{/if}
			</div>
		{:else if building && colony && selected}
			{@const tech = selected}
			<BuildingCard
				b={building}
				data={colony}
				tile={tileOf(building)}
				oninstance={(id) => (instanceId = id)}
				onapply={applyBuilding}
			>
				{#snippet actions()}
					{#if building.building_key === 'building_harvester' && building.level > 0 && !building.in_transit}
						<a href={colonyLink('move=1')} class="btn-link tile-action-btn tile-action-btn--secondary"
							>{t('colony.harvester_move')} &rarr;</a
						>
					{/if}
					{#if canBuildMore(tech)}{@render buildLink(tech, 'techtree.detail_build_another')}{/if}
				{/snippet}
			</BuildingCard>
		{:else if selected}
			{@render detail(selected)}
		{/if}
	</MobileSheet>
</div>

<CompletionPopup popup={completionPopup} onclose={() => (completionPopup = null)} />

<style>
	.load-error {
		margin: var(--space-md);
	}
	.knowledge-exact strong {
		font-size: 1.15rem;
		color: var(--color-text-primary);
	}
	.preview-reason-link {
		background: none;
		border: none;
		min-height: 44px;
		padding: 0;
		font: inherit;
		color: var(--color-accent);
		cursor: pointer;
		text-align: left;
	}
	.preview-reason-link:hover {
		text-decoration: underline;
	}
</style>
