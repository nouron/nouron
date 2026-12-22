<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	import Res from '#lib/components/Res.svelte';
	// Techtree: canvas renderer in lib/js/techtree-canvas.js, styles in lib/styles/techtree-view.css.
	import '#lib/styles/techtree-view.css';
	import '#lib/styles/colony-shared.css';
	import '#lib/js/techtree-canvas.js';

	import { onMount, tick } from 'svelte';
	import { fly, fade } from 'svelte/transition';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { refreshShell, setAp, shell } from '#lib/stores/shell.ts';
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import EntityInfo from '#lib/components/EntityInfo.svelte';
	import AdvisorCard, { type Slot as AdvisorSlot, type Result as AdvisorResult } from '#lib/components/AdvisorCard.svelte';
	import { setHint, type Shell } from '#lib/stores/shell.ts';
	import { cardTitle } from '#lib/cardTitle.ts';
	import Typed from '#lib/components/Typed.svelte';
	import { isPhone } from '#lib/stores/viewport.ts';
	import InfoSheet from '#lib/components/InfoSheet.svelte';
	import ApUpgradeButton from '#lib/components/ApUpgradeButton.svelte';
	import { t } from '#lib/i18n.ts';
	import { clickBatcher } from '#lib/js/clickBatch.ts';

	type TechType = 'building' | 'research' | 'ship' | 'personell';
	type EffectLine = { text?: string; chip?: { cls: string; abbr: string; value: string | number } };
	type ApCap = { cap: number; spent: number; remaining: number } | null;
	type Instance = {
		instance_id: number;
		level: number;
		max_level: number | null;
		status_points: number;
		max_status_points: number;
	};
	type Tech = {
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
		unlocks_next_level: EffectLine[];
		effects_current_level: EffectLine[];
		max_level: number | null;
		image_slug: string | null;
		is_instanced: boolean;
		is_path?: boolean;
		key?: string | null;
		max_instances: number | null;
		instances: Instance[];
		menu_buildable: boolean;
		acquire_hint: string | null;
		hangar_cap: number | null;
		ap_spend: number;
		ap_for_levelup: number;
		ap_available: number;
		ap_cap: ApCap;
		// Lab preview only: progress from cantina bonus AP as a rough word (silent research).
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
	let toast = $state<{ message: string; type: 'error' | 'info' } | null>(null);
	let tree: Canvas | null = null;
	let toastTimer: ReturnType<typeof setTimeout>;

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
		techs_trader: 'trader_female',
		techs_strategist: 'strategist_male'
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
				return tech.instances.length > 0 ? t('techtree.advisor_placed') : t('techtree.advisor_not_placed');
			return instanceCountLabel(tech);
		}
		if (tech.status === 'built')
			return tech.level > 0
				? t('techtree.level_label', { level: tech.level }) + (tech.max_level ? '/' + tech.max_level : '')
				: t('techtree.status_built');
		return gate[tech.status] ?? tech.status;
	}

	function instanceCountLabel(tech: Tech) {
		const placed = tech.instances?.length ?? 0;
		return tech.max_instances ? `${placed} / ${tech.max_instances}` : String(placed);
	}

	function hasInstanceRoom(tech: Tech) {
		const placed = tech.instances?.length ?? 0;
		if (!tech.is_instanced) return placed === 0;
		return tech.max_instances == null || placed < tech.max_instances;
	}

	const canBuildMore = (tech: Tech) => tech.menu_buildable !== false && hasInstanceRoom(tech);
	const acquireHint = (tech: Tech) =>
		tech.menu_buildable !== false || !tech.acquire_hint ? '' : hasInstanceRoom(tech) ? tech.acquire_hint : '';

	function instanceLevelLabel(inst: Instance) {
		if (inst.level === 0) return t('techtree.detail_instance_construction');
		if (inst.max_level === null) return t('techtree.detail_instance_level_uncapped', { level: inst.level });
		return t('techtree.detail_instance_level', { level: inst.level, max: inst.max_level });
	}

	const colonyLink = (params: Record<string, number>) =>
		`/colony?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`;

	/** The condition shows in the card's facts when exactly one instance stands; with several, the list below tells. */
	const singleInstanceCondition = (tech: Tech) => {
		const only = tech.instances?.length === 1 ? tech.instances[0] : null;
		return only && only.level > 0 ? { sp: only.status_points, max: only.max_status_points } : null;
	};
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
	function applyAdvisor(res: AdvisorResult) {
		if (res.slots) advisorSlots = res.slots;
		if (res.apAvailable !== undefined) setAp(res.apAvailable);
		if ('activeHint' in res) setHint(res.activeHint as Shell['active_hint']);
		refreshShell();
		void loadTree();
	}

	const showSubhead = (tech: Tech) =>
		(tech.type === 'building' && !tech.is_instanced && tech.level > 0) || (tech.type === 'research' && tech.level > 0);

	// Fixed bottom chrome (navigation + debug bar), published by the (game) layout.
	const bottomH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-bottom-h')) || 0;

	// Size the stage to the viewport below whatever sits above it; the side panel starts at the same line.
	function fit() {
		if (!page || !stage) return;
		const top = Math.max(0, stage.getBoundingClientRect().top);
		page.style.setProperty('--tt-top', `${top}px`);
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

	function showToast(message: string, type: 'error' | 'info' = 'error') {
		clearTimeout(toastTimer);
		toast = { message, type };
		toastTimer = setTimeout(() => (toast = null), 3500);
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
			refreshShell(); // a new knowledge level takes supply: the header bar must follow
			showToast(t('techtree.toast_level_reached', { name: tech.name, level: tech.level }), 'info');
		} else if (json.levelup_blocked_message) showToast(json.levelup_blocked_message);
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

{#snippet chipList(lines: EffectLine[])}
	<ul class="detail-list detail-list--chips">
		{#each lines as line, idx (idx)}
			<li>
				{#if line.chip}
					<Res res={line.chip.cls} label={line.chip.abbr} amount={line.chip.value} />
				{:else}
					<span class="res-chip res-chip--neutral">{line.text}</span>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet effects(tech: Tech)}
	{#if tech.required_list?.length}
		<div class="detail-row detail-row--wide">
			<span class="detail-row-label">{t('techtree.detail_required')}</span>
			{@render chipList(tech.required_list.map((text) => ({ text })))}
		</div>
	{/if}
	{#if tech.effects_current_level?.length}
		<div class="detail-row">
			<span class="detail-row-label">{t('techtree.detail_effects_current_level')}</span>
			{@render chipList(tech.effects_current_level)}
		</div>
	{/if}
	{#if tech.unlocks_next_level?.length}
		<div class="detail-row">
			<span class="detail-row-label">{t('techtree.detail_effects_next_level')}</span>
			{@render chipList(tech.unlocks_next_level)}
		</div>
	{/if}
{/snippet}

{#if firstVisit}<InfoSheet screen="techtree" ondismiss={() => (firstVisit = false)} />{/if}

{#snippet detail(tech: Tech)}
		<div class="detail-inner detail-cat-{tech.type}">
			<div class="detail-head">
				<div class="detail-badges">
					<span class="detail-type-badge">{t('techtree.type_' + tech.type)}</span>
					{#if !showSubhead(tech)}
						<span class="tech-status-chip chip-{tech.status}">{statusLabel(tech)}</span>
					{/if}
				</div>
				<button class="detail-x" onclick={() => closeDetail()} aria-label={t('techtree.detail_close')}
					>&#215;</button
				>
			</div>

			<h3 class="detail-title">{tech.name}</h3>

			{#if pictureOf(tech)}
				<div class="building-detail-wrap">
					<div class="building-detail-img-wrap">
						<img
							class="building-detail-img"
							src={pictureOf(tech)}
							alt={tech.name}
							onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')}
						/>
						<div class="card-caption"><h3 class="card-caption__title">{cardName(tech)}</h3></div>
					</div>
				</div>
			{/if}
			{#if tech.type === 'personell'}
				{#if tech.description}<p class="building-detail-description"><Typed text={tech.description} /></p>{/if}
			{:else}
				<EntityInfo
					description={tech.description}
					required={tech.required_list ?? []}
					colonists={tech.workplaces ?? 0}
					level={tech.type === 'research' || tech.type === 'building' ? tech.level : null}
					maxLevel={tech.max_level}
					condition={singleInstanceCondition(tech)}
					now={tech.effects_current_level ?? []}
					next={tech.unlocks_next_level ?? []}
				/>
			{/if}

			<div class="detail-body">
				{#if tech.type === 'personell'}
					{@render effects(tech)}
					<a href="/advisors" class="detail-cta-link">{t('techtree.detail_advisor_link')} &rarr;</a>
				{:else if tech.type === 'building'}
					{#if tech.instances.length > 0}
						<div class="detail-row detail-row--instances">
							<span class="detail-row-label">{t('techtree.detail_instance_list')}</span>
							<ul class="detail-instance-list">
								{#each tech.instances as inst (inst.instance_id)}
									<li class="detail-instance">
										<span class="detail-instance-level">{instanceLevelLabel(inst)}</span>
										{#if inst.level > 0}
											<span class="detail-instance-condition"
												>{t('techtree.detail_instance_condition', {
													sp: inst.status_points,
													max: inst.max_status_points
												})}</span
											>
										{/if}
										<a class="detail-instance-link" href={colonyLink({ building: tech.id, instance: inst.instance_id })}
											>{t('techtree.detail_instance_tile_link')} &rarr;</a
										>
									</li>
								{/each}
							</ul>
						</div>
					{/if}
					{#if canBuildMore(tech)}
						<a href={colonyLink({ build: tech.id })} class="detail-cta-link">{t('techtree.detail_colony_link')} &rarr;</a>
					{/if}
					{#if acquireHint(tech)}
						<p class="detail-ap-hint">{acquireHint(tech)}</p>
					{/if}
				{:else if tech.type === 'research' && preview}
					<!-- Without a lab (2026-11-26): researchable with its own building, progress as words; the lab adds numbers. -->
					{#if hasBonusProgress(tech)}
						<div class="detail-row preview-bonus" data-bonus-progress>
							<span class="detail-row-label">{t('techtree.preview_bonus_label')}</span>
							<span class="preview-bonus__value">
								<span class="preview-bonus__mark" aria-hidden="true"><i class="bi bi-lightbulb"></i></span>
								<strong>{tech.rough_progress_label}</strong>
							</span>
						</div>
					{/if}
					{#if tech.status !== 'locked' && tech.investable}
						<div class="detail-ap-section">
							<button type="button" class="tile-action-btn" disabled={apAvailable <= 0 || tech.cap_reached} onclick={() => investAp(tech)}>
								<span class="tile-action-btn__body">{t('techtree.detail_ap_invest')}</span>
								<span class="tile-action-btn__costs"><span class="ap-chip ap-cost-chip ap-chip--research">1 AP</span></span>
							</button>
							{#if tech.cap_reached}<p class="detail-ap-hint">{t('techtree.preview_cap_reached')}</p>{/if}
							<p class="detail-ap-hint">
								{t('techtree.preview_lab_adds')}
								{#if labNode()}<button type="button" class="detail-cta-link preview-reason-link" onclick={focusLab}
										>{t('techtree.preview_to_lab')} &rarr;</button
									>{/if}
							</p>
						</div>
					{/if}
				{:else if tech.type === 'research'}
					{#if tech.ap_for_levelup > 0 && tech.status !== 'locked'}
						<div class="detail-ap-section">
							<ApUpgradeButton
								row={tech}
								capAtStart
								label="{t('techtree.detail_ap_invest')} {tech.ap_spend}/{tech.ap_for_levelup}"
								chip="research"
								blocked={apAvailable <= 0 || tech.ap_spend >= tech.ap_for_levelup}
								capTip={t('techtree.knowledge_ap_cap_tooltip')}
								tipId="ap-cap-tip-tech"
								onclick={() => investAp(tech)}
							/>
							{#if tech.ap_cap && tech.ap_spend < tech.ap_for_levelup}
								<p class="detail-ap-hint">
									{t('techtree.knowledge_ap_cap_today', { spent: tech.ap_cap.spent, cap: tech.ap_cap.cap })}
								</p>
							{/if}
							{#if apAvailable <= 0 && tech.ap_spend < tech.ap_for_levelup}
								<p class="detail-ap-hint">{t('techtree.hint_no_research_ap')}</p>
							{/if}
						</div>
					{/if}
				{:else if tech.type === 'ship'}
					{#if tech.level > 0}
						<div class="detail-row">
							<span class="detail-row-label">{t('techtree.detail_count')}</span>
							<span>{tech.level}{tech.hangar_cap ? ' / ' + tech.hangar_cap : ''}</span>
						</div>
					{/if}
				{/if}
			</div>

			<button class="detail-close" onclick={() => closeDetail()}>{t('techtree.detail_close')}</button>
		</div>
{/snippet}

{#if loadError}
	<p class="error load-error" role="alert">{loadError}</p>
{/if}

<div class="techtree-page" class:techtree-page--panel={selected} bind:this={page}>
	{#if toast}
		<div class="techtree-toast techtree-toast--{toast.type}" role="status" aria-live="polite" transition:fade>
			<ResText text={toast.message} />
		</div>
	{/if}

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

	{#if selected}
		{#if $isPhone}
			<!-- Phones: card sheet like the colony detail. One sheet for every type (swapping sheets would close the new one
			     through the history entry of the old one); an advisor brings its own card. -->
			<MobileSheet
				open={true}
				title={cardName(selected)}
				onclose={() => closeDetail()}
				returnFocus={() => canvas}
				bodyClass={selected.type === 'personell' ? '' : 'tech-panel tech-panel--sheet'}
				card
				fit
				bare={selected.type === 'personell'}
				captioned={selected.type === 'personell' || !!pictureOf(selected)}
			>
				{#if selected.type === 'personell'}
					{#if advisorSlot}
						<div class="techtree-advisor-card">
							<AdvisorCard slot={advisorSlot} {juniorUpkeep} onapply={applyAdvisor} />
						</div>
					{/if}
				{:else}
					{@render detail(selected)}
				{/if}
			</MobileSheet>
		{:else}
			<!-- Desktop: side panel, same content as the phone card (only the close cross is panel chrome). -->
			<aside class="tech-panel" transition:fly={{ x: 300, duration: 200 }}>
				{#if selected.type === 'personell' && advisorSlot}
					<button class="detail-x tech-panel__x" onclick={() => closeDetail()} aria-label={t('techtree.detail_close')}>&#215;</button>
					<div class="techtree-advisor-card">
						<AdvisorCard slot={advisorSlot} {juniorUpkeep} onapply={applyAdvisor} />
					</div>
				{:else}
					{@render detail(selected)}
				{/if}
			</aside>
		{/if}
	{/if}
</div>

<style>
	.load-error {
		margin: var(--space-md);
	}
	.preview-bonus__value {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-xs) var(--space-sm);
	}
	.preview-bonus__mark {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		corner-shape: round;
		background: var(--color-accent);
		color: #ffffff;
		font-size: 0.75rem;
	}
	.preview-reason-link {
		background: none;
		border: none;
		padding: 0;
		font: inherit;
		color: var(--color-accent);
		cursor: pointer;
		text-align: left;
	}
	.preview-reason-link:hover {
		text-decoration: underline;
	}
	.preview-reason p {
		margin: var(--space-xs) 0;
	}
</style>
