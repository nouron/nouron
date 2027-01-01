<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	// Techtree: what can be unlocked and what it needs. Its cards are those of the colony, the hangar and the advisor screen,
	// with the same buttons (owner 2027-01-01); only what needs a field on the map leads to the colony.
	// Canvas renderer in lib/js/techtree-canvas.js, styles in lib/styles/techtree-view.css.
	import '#lib/styles/techtree-view.css';
	import '#lib/styles/colony-shared.css';
	import '#lib/js/techtree-canvas.js';

	import { onMount, tick } from 'svelte';
	import { page as route } from '$app/state';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { refreshShell, setAp, setHint, shell, type Shell } from '#lib/stores/shell.ts';
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import EntityInfo, { type Gains } from '#lib/components/EntityInfo.svelte';
	import FlipCard from '#lib/components/FlipCard.svelte';
	import BuildingCard, { isPlaced } from '#lib/components/BuildingCard.svelte';
	import CompletionPopup from '#lib/components/CompletionPopup.svelte';
	import HangarDialogs from '#lib/components/HangarDialogs.svelte';
	import Res from '#lib/components/Res.svelte';
	import ShipCard from '#lib/components/ShipCard.svelte';
	import type { ActionResult, ColonyData } from '#lib/colony.ts';
	import { freeBays, type HangarData } from '#lib/hangar.ts';
	import AdvisorCard, { type Slot as AdvisorSlot } from '#lib/components/AdvisorCard.svelte';
	import { cardTitle } from '#lib/cardTitle.ts';
	import KnowledgeCard, { type Knowledge } from '#lib/components/KnowledgeCard.svelte';
	import { showToast } from '#lib/stores/toast.ts';
	import InfoSheet from '#lib/components/InfoSheet.svelte';
	import { t } from '#lib/i18n.ts';

	type TechType = 'building' | 'research' | 'ship' | 'personell';
	type Tech = Gains & {
		id: number;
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
		/** Price of the first one; null once it stands. */
		placement_cost: { regolith: number; compounds: number } | null;
		salvage?: string | null;
		menu_buildable: boolean;
		acquire_hint: string | null;
		hangar_cap: number | null;
		/** Without a lab: the word for the progress of the next level, and whether there is any. */
		rough_progress_label?: string | null;
		bonus_progress?: boolean;
		ap_spend: number;
		ap_for_levelup: number;
	};
	type Phases = Record<string, { cc_level: number; items: Tech[] }>;
	type Edge = Record<string, unknown>;
	type Canvas = {
		goToBand(band: number): void;
		select(key: string): void;
		clearSelection(): void;
		resize(): void;
		refresh(a?: null, edges?: Edge[]): void;
		setFilter(cat: string | null, animated: boolean): void;
		focusNode(key: string, o: { bottom: number }): void;
	};

	// Legacy globals from public/js (framework-free, set on window).
	const w = window as unknown as {
		TechtreeCanvas: { create(opts: object): Canvas };
	};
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
	let loadError = $state('');
	let firstVisit = $state(false);
	// Server flag: no Analytics Lab yet -> knowledge nodes carry only title and lock reason.
	let preview = $state(false);
	let labBroken = $state(false);
	let tree: Canvas | null = null;

	// One view per advisor: only their entries, packed tier by tier. Each needs the building of the advisor to work;
	// the builder's stands from the start. The fourth shows the advisors themselves and needs none.
	const FILTERS: { type: TechType; slug: string; name: string; kind: string; swatch: string }[] = [
		{ type: 'building', slug: 'engineer', name: t('advisors.engineer'), kind: t('techtree.legend_building'), swatch: 'b' },
		{ type: 'research', slug: 'scientist', name: t('advisors.scientist'), kind: t('techtree.legend_research'), swatch: 'k' },
		{ type: 'ship', slug: 'pilot', name: t('advisors.pilot'), kind: t('techtree.legend_ship'), swatch: 's' },
		{ type: 'personell', slug: 'advisors', name: t('techtree.legend_advisor'), kind: '', swatch: 'a' }
	];
	let filter = $state<TechType | null>(null);
	let hangarWorks = $state(false);
	/** Why a view is closed; null while it is open. */
	function filterBlocked(type: TechType | null): string | null {
		if (type === 'research' && preview) return t('techtree.filter_needs_lab');
		if (type === 'ship' && !hangarWorks) return t('techtree.filter_needs_hangar');
		return null;
	}
	function setFilter(type: TechType | null, animated = true) {
		const why = filterBlocked(type);
		if (why) return showToast(why);
		filter = type;
		tree?.setFilter(type && CAT[type], animated);
		// Kept for the tab, not in the address: the layout builds the page anew on every change of it, without transition.
		sessionStorage.setItem('techtree-view', FILTERS.find((f) => f.type === type)?.slug ?? '');
	}
	const tierEmpty = (n: number) => filter !== null && !phases[n].items.some((i) => i.type === filter);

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

	const cardName = (tech: Tech) => (tech.type === 'building' ? cardTitle(tech.name, tech.level, tech.tier_label ?? null) : tech.name);

	// An advisor opens as the same card as on the advisor screen; its slot comes from there.
	let advisorSlots = $state<AdvisorSlot[]>([]);
	let juniorUpkeep = $state(10);
	// Without their building they have no slot of their own yet, only a preview of one.
	const advisorSlot = $derived.by(() => {
		const role = selected?.type === 'personell' ? selected.key?.replace('techs_', '') : null;
		return role ? advisorSlots.find((s) => (s.preview_advisor_key ?? s.key) === role) : undefined;
	});

	// A placed building opens as its card of the colony, a ship in the hangar as its card of the hangar; with several, the
	// back has a tab for each.
	let colony = $state<ColonyData | null>(null);
	let hangar = $state<HangarData | null>(null);
	let instance = $state<number | null>(null);
	let bay = $state<number | null>(null);
	let dialogs = $state<HangarDialogs>();
	let completionPopup = $state<{ title: string; text: string } | null>(null);
	const placed = $derived.by(() => {
		const d = colony;
		if (!d || selected?.type !== 'building') return null;
		const all = d.buildings.filter((b) => b.building_id === selected!.id && isPlaced(b, d)).sort((a, b) => a.instance_id - b.instance_id);
		return all.find((b) => b.instance_id === instance) ?? all[0] ?? null;
	});
	const field = $derived(colony?.tiles.find((f) => placed && f.q === placed.tile_x && f.r === placed.tile_y) ?? null);
	const docks = $derived(hangar?.slots.filter((s) => selected?.type === 'ship' && s.ship?.ship_id === selected.id) ?? []);
	const dock = $derived(docks.find((s) => s.bay === bay) ?? docks[0] ?? null);

	/** An action went through: header and tree show the new state. */
	async function acted(res: { [k: string]: unknown }) {
		if (typeof res.apAvailable === 'number') setAp(res.apAvailable);
		if ('activeHint' in res) setHint(res.activeHint as Shell['active_hint']);
		refreshShell();
		await loadTree();
	}
	async function onBuilding(res: ActionResult) {
		await acted(res);
		if (res.leveled_up && res.completion_popup) completionPopup = res.completion_popup;
	}

	/** Second line in the box: level, bar, numbers. Advisors: rank and the way to the next one. */
	function progressOf(tech: Tech) {
		if (tech.type === 'research' && !preview && tech.status !== 'locked' && tech.ap_for_levelup > 0)
			return {
				left: t('techtree.level_label', { level: tech.level }) + (tech.max_level ? '/' + tech.max_level : ''),
				right: `${tech.ap_spend} / ${tech.ap_for_levelup} AP`,
				part: tech.ap_spend / tech.ap_for_levelup
			};
		const advisor = tech.type === 'personell' && advisorSlots.find((s) => s.personell_id === tech.id)?.advisor;
		if (advisor && advisor.next_rank_ticks)
			return {
				left: advisor.rank_name,
				right: t('techtree.progress_sols', { n: `${advisor.active_ticks} / ${advisor.next_rank_ticks}` }),
				part: advisor.active_ticks / advisor.next_rank_ticks
			};
		return null;
	}

	async function onKnowledge(id: number, tech: Partial<Knowledge>, leveledUp: boolean) {
		const item = flatItems().find((i) => i.type === 'research' && i.id === id);
		if (item) Object.assign(item, tech);
		if (leveledUp) await loadTree();
		else tree?.refresh();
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
		instance = null;
		bay = null;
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


	type TreeData = { phases: Phases; edges: Edge[]; first_visit: boolean; preview?: boolean; lab_broken: boolean; hangar_works: boolean };

	// Initial load builds the canvas; later loads (lab built/dismantled) merge into the existing
	// objects so selection and zoom survive.
	async function loadTree() {
		const [data, advisors, colonyData, hangarData] = await Promise.all([
			api<TreeData>('/techtree'),
			api<{ slots: AdvisorSlot[]; junior_upkeep: number }>('/advisors'),
			api<ColonyData>('/colony'),
			api<HangarData>('/hangar')
		]);
		advisorSlots = advisors.slots;
		colony = colonyData;
		hangar = hangarData;
		juniorUpkeep = advisors.junior_upkeep;
		hangarWorks = data.hangar_works;
		for (const [n, phase] of Object.entries(data.phases)) for (const it of phase.items) it.band = Number(n);
		preview = data.preview === true;
		labBroken = data.lab_broken;
		edges = data.edges ?? [];
		if (tree) {
			for (const [n, phase] of Object.entries(data.phases)) {
				for (const u of phase.items) {
					const item = phases[n]?.items.find((i) => i.id === u.id && i.type === u.type);
					if (item) Object.assign(item, u);
				}
			}
			tree.refresh(null, edges);
			if (filterBlocked(filter)) setFilter(null);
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
				progress: progressOf(item.ref),
				note: item.ref.status === 'locked' ? item.ref.required_desc : '',
				tag:
					(item.ref.req_cc ?? 0) > item.ref.band ? t('techtree.node_from_cc', { level: item.ref.req_cc! }) : ''
			}),
			onSelect: selectByKey,
			onBand: (band: number) => (tier = band)
		});
		// A link can open a view: ?view=scientist.
		const slug = route.url.searchParams.get('view') ?? sessionStorage.getItem('techtree-view');
		const wanted = FILTERS.find((f) => f.slug === slug)?.type;
		if (wanted && !filterBlocked(wanted)) setFilter(wanted, false);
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

{#snippet link(href: string, label: string, cost: Tech['placement_cost'] = null)}
	<a {href} class="btn-link tile-action-btn tile-action-btn--secondary">
		<span class="tile-action-btn__body">{label}</span>
		{#if cost}
			<span class="tile-action-btn__costs">
				{#if cost.regolith > 0}<Res plain res="RG" amount={cost.regolith} />{/if}
				{#if cost.compounds > 0}<Res plain res="Co" amount={cost.compounds} />{/if}
			</span>
		{/if}
	</a>
{/snippet}

<!-- Order one more of this ship type; a full hangar says so. -->
{#snippet orderShip(tech: Tech)}
	{@const free = hangar ? freeBays(hangar)[0] : undefined}
	<button
		type="button"
		class="tile-action-btn tile-action-btn--secondary"
		disabled={!free || hangar?.broken}
		onclick={() => free && dialogs?.openRequest(free.bay, tech.id)}
	>
		<span class="tile-action-btn__body">{t(free ? 'colony.hangar_nexus_request' : 'techtree.ship_no_bay')}</span>
	</button>
{/snippet}

<!-- Nothing of it stands yet: what it would bring, and the way to get it. -->
{#snippet outlook(tech: Tech)}
	{@const locked = tech.status === 'locked'}
	<FlipCard
		kind={tech.type === 'ship' ? 'ship' : 'building'}
		picture={pictureOf(tech)}
		title={tech.name}
		sub={locked ? tech.required_desc : tech.type === 'ship' ? t('techtree.ship_none') : t('techtree.advisor_not_placed')}
		dim
		actions={locked || (tech.type === 'building' && !canBuildMore(tech)) ? undefined : getIt}
	>
		{#snippet front()}
			<EntityInfo
				self={tech.name}
				description={tech.type === 'ship' ? '' : tech.description}
				gains={{ effects: tech.effects }}
				words={tech.type === 'ship' ? { once: t('techtree.detail_ship_facts') } : {}}
			/>
		{/snippet}
		<EntityInfo
			self={tech.name}
			description={tech.description}
			required={tech.required_list ?? []}
			level={tech.type === 'ship' ? null : tech.level}
			maxLevel={tech.max_level}
			gains={tech}
			words={tech.type === 'ship' ? { once: t('techtree.detail_ship_facts'), opened: t('techtree.detail_ship_flights') } : {}}
			rows={tech.salvage ? salvageRow : undefined}
		/>
		{#if acquireHint(tech)}<p class="building-card__note"><ResText text={acquireHint(tech)} /></p>{/if}
	</FlipCard>
	{#snippet salvageRow()}
		<div>
			<dt>{t('techtree.detail_ship_salvage')}</dt>
			<dd>{tech.salvage}</dd>
		</div>
	{/snippet}
	{#snippet getIt()}
		{#if tech.type === 'ship'}{@render orderShip(tech)}{:else}{@render link(`/colony?build=${tech.id}`, t('techtree.detail_colony_link'), tech.placement_cost)}{/if}
	{/snippet}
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
					class:plain-tab--active={tier === n && !tierEmpty(n)}
					disabled={tierEmpty(n)}
					aria-pressed={tier === n}
					onclick={() => tree?.goToBand(n)}>T{n}</button
				>
			{/each}
		</div>
		<div class="techtree-dots" bind:this={dots} hidden role="group" aria-label={t('techtree.columns_label')}></div>
	</div>

	<!-- Filter and legend in one: the swatch is the colour of the boxes. -->
	<div class="techtree-filter" bind:this={legendEl} role="group" aria-label={t('techtree.filter_label')}>
		<button
			type="button"
			class="plain-tab"
			class:plain-tab--active={filter === null}
			aria-pressed={filter === null}
			onclick={() => setFilter(null)}>{t('techtree.filter_all')}</button
		>
		{#each FILTERS as f (f.type)}
			{@const why = filterBlocked(f.type)}
			<button
				type="button"
				class="plain-tab"
				class:plain-tab--active={filter === f.type}
				aria-pressed={filter === f.type}
				aria-disabled={!!why}
				title={why}
				onclick={() => setFilter(f.type)}
			>
				{f.name}
				<span class="tt-leg"><span class="tt-sw tt-sw--{f.swatch}"></span>{f.kind}</span>
			</button>
		{/each}
	</div>

	<!-- Text alternative to the canvas: keyboard / screen-reader way to open a node -->
	<ul class="tt-sr">
		{#each flatItems().filter((i) => !filter || i.type === filter) as tech (keyOf(tech))}
			<li>
				<button type="button" onclick={() => openDetail(tech)}>
					{tech.name} ({t('techtree.type_' + tech.type)}, {statusLabel(tech)}){tech.required_desc
						? ' — ' + tech.required_desc
						: ''}
				</button>
			</li>
		{/each}
	</ul>

	<!-- One sheet for every type: swapping sheets would close the new one through the history entry of the old one. -->
	<MobileSheet
		open={!!selected}
		title={selected ? cardName(selected) : ''}
		onclose={() => closeDetail()}
		returnFocus={() => canvas}
		card
		fit
		bare
		captioned
	>
		{#if selected}
			{@const tech = selected}
			<!-- The frame stands before the card is loaded: the card's way in is measured on it. -->
			<div class="flip-sheet">
				{#if tech.type === 'personell'}
					{#if advisorSlot}<AdvisorCard slot={advisorSlot} {juniorUpkeep} onapply={acted} />{/if}
				{:else if tech.type === 'research'}
					<KnowledgeCard k={tech as unknown as Knowledge} {preview} {labBroken} onupdate={onKnowledge} />
				{:else if placed && colony}
					{@const b = placed}
					<BuildingCard {b} data={colony} tile={field} oninstance={(id) => (instance = id)} onapply={onBuilding}>
						{#snippet more()}
							<div class="card-links">
								{#if canBuildMore(tech)}{@render link(`/colony?build=${tech.id}`, t('techtree.detail_build_another'))}{/if}
								{@render link(`/colony?building=${b.building_id}&instance=${b.instance_id}`, t('techtree.to_colony'))}
							</div>
						{/snippet}
					</BuildingCard>
				{:else if dock?.ship && hangar}
					<ShipCard
						ship={dock.ship}
						bay={dock.bay}
						data={hangar}
						bays={docks.map((s) => s.bay)}
						onbay={(n) => (bay = n)}
						onmissions={(n) => dialogs?.openMissions(n)}
						onapply={acted}
						more={freeBays(hangar).length ? another : undefined}
					/>
					{#snippet another()}{@render orderShip(tech)}{/snippet}
				{:else}
					{@render outlook(tech)}
				{/if}
			</div>
		{/if}
	</MobileSheet>
	{#if hangar}<HangarDialogs bind:this={dialogs} data={hangar} onapply={acted} />{/if}
	<CompletionPopup popup={completionPopup} onclose={() => (completionPopup = null)} />
</div>

<style>
	/* The ways to the map share a line, so the facts keep their room on a small phone. */
	.card-links {
		display: flex;
		gap: 0.5rem;
	}
	.card-links :global(a) {
		flex: 1 1 0;
		justify-content: center;
		padding-inline: 0.4rem;
		font-size: 0.85rem;
		text-align: center;
	}
	.load-error {
		margin: var(--space-md);
	}
</style>
