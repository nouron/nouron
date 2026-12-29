<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	// Techtree: what can be unlocked and what it needs. It only informs; every card links to the screen that acts.
	// Canvas renderer in lib/js/techtree-canvas.js, styles in lib/styles/techtree-view.css.
	import '#lib/styles/techtree-view.css';
	import '#lib/styles/colony-shared.css';
	import '#lib/js/techtree-canvas.js';

	import { onMount, tick } from 'svelte';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { shell } from '#lib/stores/shell.ts';
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import EntityCard from '#lib/components/EntityCard.svelte';
	import type { Gains } from '#lib/components/EntityInfo.svelte';
	import AdvisorCard, { type Slot as AdvisorSlot } from '#lib/components/AdvisorCard.svelte';
	import { cardTitle } from '#lib/cardTitle.ts';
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
		menu_buildable: boolean;
		acquire_hint: string | null;
		hangar_cap: number | null;
		/** Without a lab: the word for the progress of the next level, and whether there is any. */
		rough_progress_label?: string | null;
		bonus_progress?: boolean;
	};
	type Phases = Record<string, { cc_level: number; items: Tech[] }>;
	type Edge = Record<string, unknown>;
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

	/** The screen that acts on this entry; none while it is locked. */
	function target(tech: Tech): { href: string; label: string } | null {
		if (tech.status === 'locked') return null;
		if (tech.type === 'research') return { href: `/lab?knowledge=${tech.id}`, label: t('techtree.to_lab') };
		if (tech.type === 'ship') return { href: '/hangar', label: t('techtree.to_hangar') };
		if (tech.type === 'personell')
			return { href: `/advisors?advisor=${(tech.key ?? '').replace('techs_', '')}`, label: t('techtree.to_advisors') };
		return tech.level > 0 ? { href: `/colony?building=${tech.id}`, label: t('techtree.to_colony') } : null;
	}
	const cardName = (tech: Tech) => (tech.type === 'building' ? cardTitle(tech.name, tech.level, tech.tier_label ?? null) : tech.name);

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


	type TreeData = { phases: Phases; edges: Edge[]; first_visit: boolean; preview?: boolean };

	// Initial load builds the canvas; later loads (lab built/dismantled) merge into the existing
	// objects so selection and zoom survive.
	async function loadTree() {
		const data = await api<TreeData>('/techtree');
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

{#snippet link(to: { href: string; label: string })}
	<a href={to.href} class="btn-link tile-action-btn tile-action-btn--secondary">{to.label} &rarr;</a>
{/snippet}

{#snippet detail(tech: Tech)}
	{@const to = target(tech)}
	{@const buildable = tech.type === 'building' && tech.status !== 'locked' && canBuildMore(tech)}
	{@const amount = tech.is_instanced ? instanceCountLabel(tech) : tech.level + (tech.hangar_cap ? ' / ' + tech.hangar_cap : '')}
	<div class="detail-inner">
		{#snippet count()}
			<div>
				<dt>{t('techtree.detail_count')}</dt>
				<dd>{amount}</dd>
			</div>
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
			rows={tech.level > 0 && (tech.type === 'ship' || tech.is_instanced) ? count : undefined}
		/>
		{#if acquireHint(tech)}
			<div class="detail-body"><p class="detail-ap-hint"><ResText text={acquireHint(tech)} /></p></div>
		{/if}
		{#if to || buildable}
			<div class="card-actions">
				{#if buildable}{@render link({
						href: `/colony?build=${tech.id}`,
						label: t(tech.level > 0 ? 'techtree.detail_build_another' : 'techtree.detail_colony_link')
					})}{/if}
				{#if to}{@render link(to)}{/if}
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
				{#if advisorSlot}<AdvisorCard slot={advisorSlot} {juniorUpkeep} link={target(selected)} />{/if}
			</div>
		{:else if selected}
			{@render detail(selected)}
		{/if}
	</MobileSheet>
</div>

<style>
	.load-error {
		margin: var(--space-md);
	}
</style>
