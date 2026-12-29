<script lang="ts">
	// Lab: all knowledge at a glance, and the only place where AP go into it. A row opens the knowledge card.
	import '#lib/styles/techtree-view.css'; // body of the card
	import '#lib/styles/colony-shared.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { refreshShell, setAp, shell } from '#lib/stores/shell.ts';
	import ApUpgradeButton from '#lib/components/ApUpgradeButton.svelte';
	import EntityCard from '#lib/components/EntityCard.svelte';
	import type { Gains } from '#lib/components/EntityInfo.svelte';
	import InfoSheet from '#lib/components/InfoSheet.svelte';
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import ResText from '#lib/components/ResText.svelte';
	import { cardTitle } from '#lib/cardTitle.ts';
	import { showToast } from '#lib/stores/toast.ts';
	import { t } from '#lib/i18n.ts';
	import { clickBatcher } from '#lib/js/clickBatch.ts';
	import KnowledgeSteps from './KnowledgeSteps.svelte';

	type Knowledge = Gains & {
		id: number;
		key: string;
		name: string;
		level: number;
		/** Unknown without a lab. */
		max_level: number | null;
		status: 'built' | 'available' | 'locked';
		required_desc: string | null;
		required_list: string[];
		description: string | null;
		/** Its building stands and a level is still open. */
		investable: boolean;
		/** Without a lab: today's AP cap for this knowledge is used up. */
		cap_reached?: boolean;
		ap_spend: number;
		ap_for_levelup: number;
		ap_cap: { cap: number; spent: number; remaining: number } | null;
		/** Progress of the next level as a step 1–3 (null: none yet) and the word for it. */
		rough_progress: number | null;
		rough_progress_label: string | null;
	};
	type OrderResponse = {
		success: boolean;
		message?: string;
		leveled_up?: boolean;
		levelup_blocked_message?: string | null;
		tech?: Partial<Knowledge>;
		ap_available?: number;
	};

	let knowledge = $state<Knowledge[]>([]);
	// No Analytics Lab yet: progress in words instead of numbers.
	let preview = $state(false);
	let labBroken = $state(false);
	let firstVisit = $state(false);
	let loadError = $state('');
	let selectedId = $state<number | null>(null);
	const selected = $derived(knowledge.find((k) => k.id === selectedId) ?? null);
	const ap = $derived($shell?.colony_ap ?? 0);

	const picture = (k: Knowledge) => `/img/${k.key.replace(/^knowledge_/, 'knowledge/')}.webp`;
	const isOpen = (k: Knowledge) => k.status !== 'locked' && (preview ? k.investable : k.ap_for_levelup > 0);

	async function load() {
		const d = await api<{ knowledge: Knowledge[]; preview: boolean; lab_broken: boolean; first_visit: boolean }>('/lab');
		knowledge = d.knowledge;
		preview = d.preview;
		labBroken = d.lab_broken;
		return d;
	}

	// Quick repeated clicks go out as one request with the AP count (clickBatcher).
	const batchers = new Map<number, () => void>();
	function invest(id: number) {
		let click = batchers.get(id);
		if (!click) batchers.set(id, (click = clickBatcher((n) => send(id, n))));
		click();
	}

	async function send(id: number, points: number) {
		const res = await api<OrderResponse>(`/techtree/research/${id}/order`, {
			method: 'POST',
			body: { order: 'add', ap: points },
			allowError: true
		});
		if (!res.success) return showToast(res.message ?? t('techtree.toast_invest_failed'));
		const k = knowledge.find((x) => x.id === id);
		if (k && res.tech) Object.assign(k, res.tech);
		if (res.ap_available !== undefined) setAp(res.ap_available);
		if (res.leveled_up) {
			if (k) showToast(t('techtree.toast_level_reached', { name: k.name, level: k.level }), 'info');
			refreshShell(); // a new level takes supply: the header bar must follow
			await load(); // new effects, and one knowledge can change another's costs
		} else if (res.levelup_blocked_message) showToast(res.levelup_blocked_message);
	}

	onMount(() => {
		load()
			.then((d) => {
				firstVisit = d.first_visit;
				// Deep link ?knowledge=ID (techtree card).
				selectedId = parseInt(page.url.searchParams.get('knowledge') ?? '', 10) || null;
			})
			.catch((e) => {
				if (!(e instanceof ApiError && e.status === 401)) loadError = String(e.message ?? e);
			});
	});
</script>

<svelte:head><title>{t('colony.nav_lab')} – Nouron</title></svelte:head>

{#if firstVisit}<InfoSheet screen="lab" ondismiss={() => (firstVisit = false)} />{/if}
{#if loadError}<p class="error load-error" role="alert">{loadError}</p>{/if}

<div class="lab-page">
	<h1 class="sr-only">{t('colony.nav_lab')}</h1>
	<ul class="lab-list">
		{#each knowledge as k (k.id)}
			<li>
				<button type="button" class="plain lab-row" class:lab-row--locked={k.status === 'locked'} onclick={() => (selectedId = k.id)}>
					<img src={picture(k)} alt="" />
					<span class="lab-row__text">
						<span class="lab-row__name">{k.name}</span>
						<span class="lab-row__line">
							{#if k.level > 0 || k.max_level}
								<span class="lab-row__level"
									>{t('techtree.level_label', { level: k.level })}{k.max_level ? `/${k.max_level}` : ''}</span
								>
							{/if}
							{#if k.status === 'locked'}
								<span class="lab-row__note">{k.required_desc}</span>
							{:else if isOpen(k) && !preview}
								<span class="lab-row__bar" aria-hidden="true"
									><span style="width: {Math.min(100, (k.ap_spend / k.ap_for_levelup) * 100)}%"></span></span
								>
								<span class="lab-row__note">{k.ap_spend} / {k.ap_for_levelup} AP</span>
							{:else if k.rough_progress_label || k.level < 1}
								<span class="lab-row__note">{k.rough_progress_label ?? t('knowledge.progress_none')}</span>
							{/if}
						</span>
					</span>
				</button>
			</li>
		{/each}
	</ul>

	<MobileSheet
		open={!!selected}
		title={selected ? cardTitle(selected.name, selected.level, null) : ''}
		onclose={() => (selectedId = null)}
		bodyClass="tech-panel tech-panel--sheet"
		card
		fit
		captioned
	>
		{#if selected}
			{@const k = selected}
			<div class="detail-inner">
				<EntityCard
					kind="research"
					picture={picture(k)}
					title={cardTitle(k.name, k.level, null)}
					description={k.description}
					required={k.required_list}
					level={k.level}
					maxLevel={k.max_level}
					gains={k}
				/>
				{#if isOpen(k)}
					<div class="detail-body">
						<KnowledgeSteps level={k.level} progress={k.rough_progress}>
							{#if preview}
								<p><ResText text={t(labBroken ? 'techtree.preview_lab_broken' : 'techtree.preview_lab_adds')} /></p>
							{:else}
								<p class="knowledge-exact"><strong>{k.ap_spend} / {k.ap_for_levelup}</strong> AP</p>
								{#if k.ap_cap}
									<p>{t('techtree.knowledge_ap_cap_today', { spent: k.ap_cap.spent, cap: k.ap_cap.cap })}</p>
								{/if}
								{#if ap <= 0}<p>{t('techtree.hint_no_research_ap')}</p>{/if}
							{/if}
						</KnowledgeSteps>
					</div>
					<div class="card-actions">
						{#if preview}
							<button type="button" class="tile-action-btn" disabled={ap <= 0 || k.cap_reached} onclick={() => invest(k.id)}>
								<span class="tile-action-btn__body">{t(k.cap_reached ? 'colony.ap_cap_reached' : 'techtree.detail_ap_invest')}</span>
								{#if !k.cap_reached}
									<span class="tile-action-btn__costs"><span class="ap-chip ap-cost-chip ap-chip--research">1 AP</span></span>
								{/if}
							</button>
						{:else}
							<ApUpgradeButton
								row={k}
								capAtStart
								label={t('techtree.detail_ap_invest')}
								chip="research"
								blocked={ap <= 0 || k.ap_spend >= k.ap_for_levelup}
								capTip=""
								onclick={() => invest(k.id)}
							/>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
	</MobileSheet>
</div>

<style>
	.load-error {
		margin: var(--space-md);
	}
	.lab-page {
		padding: var(--space-md) 1rem 2rem;
	}
	.lab-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.lab-row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 4.25rem;
		margin: 0;
		padding: 0.4rem 0.75rem;
		text-align: left;
		color: var(--color-text-primary);
		background: #fff;
		border: 1px solid var(--color-border-strong);
		border-left: 6px solid var(--kind-research);
		cursor: pointer;
	}
	.lab-row:hover {
		background: var(--color-surface);
	}
	.lab-row img {
		flex: none;
		width: 3.25rem;
		height: 3.25rem;
		object-fit: contain;
	}
	.lab-row--locked {
		color: var(--color-text-secondary);
		border-left-color: var(--color-border-strong);
	}
	.lab-row--locked img {
		filter: grayscale(1);
		opacity: 0.5;
	}
	.lab-row__text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.lab-row__name {
		font-weight: 700;
		font-size: 0.9rem;
		line-height: 1.2;
	}
	.lab-row__note {
		font-size: 0.78rem;
		color: var(--color-text-secondary);
	}
	.lab-row__line {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.lab-row__bar {
		flex: 1;
		height: 6px;
		overflow: hidden;
		background: var(--color-border);
	}
	.lab-row__bar > span {
		display: block;
		height: 100%;
		background: var(--kind-research);
	}
	.lab-row__level {
		flex: none;
		font-weight: 700;
		font-size: 0.78rem;
		white-space: nowrap;
	}
	.knowledge-exact strong {
		font-size: 1.15rem;
		color: var(--color-text-primary);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
