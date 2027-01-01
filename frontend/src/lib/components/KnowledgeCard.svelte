<script module lang="ts">
	// The knowledge card of the techtree: progress on the front, effects and the button that puts AP into it on the back.
	import type { Gains } from '#lib/components/EntityInfo.svelte';
	export type Knowledge = Gains & {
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
</script>

<script lang="ts">
	import '#lib/styles/colony-shared.css';
	import { api } from '#lib/stores/api.ts';
	import { refreshShell, setAp, shell } from '#lib/stores/shell.ts';
	import ApUpgradeButton from '#lib/components/ApUpgradeButton.svelte';
	import EntityInfo from '#lib/components/EntityInfo.svelte';
	import FlipCard from '#lib/components/FlipCard.svelte';
	import KnowledgeSteps from '#lib/components/KnowledgeSteps.svelte';
	import ResText from '#lib/components/ResText.svelte';
	import { cardTitle } from '#lib/cardTitle.ts';
	import { showToast } from '#lib/stores/toast.ts';
	import { t } from '#lib/i18n.ts';
	import { clickBatcher } from '#lib/js/clickBatch.ts';

	let {
		k,
		preview = false,
		labBroken = false,
		onupdate
	}: {
		k: Knowledge;
		/** No working Analytics Lab: progress in words instead of numbers. */
		preview?: boolean;
		labBroken?: boolean;
		/** New state after an investment; `leveledUp`: reload, one knowledge can change another's costs. */
		onupdate: (id: number, tech: Partial<Knowledge>, leveledUp: boolean) => void | Promise<unknown>;
	} = $props();

	type OrderResponse = {
		success: boolean;
		message?: string;
		leveled_up?: boolean;
		levelup_blocked_message?: string | null;
		tech?: Partial<Knowledge>;
		ap_available?: number;
	};

	const ap = $derived($shell?.colony_ap ?? 0);
	const picture = $derived(`/img/${k.key.replace(/^knowledge_/, 'knowledge/')}.webp`);
	const open = $derived(k.status !== 'locked' && (preview ? k.investable : k.ap_for_levelup > 0));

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
		const name = k.name;
		if (res.ap_available !== undefined) setAp(res.ap_available);
		if (res.leveled_up) {
			showToast(t('techtree.toast_level_reached', { name, level: res.tech?.level ?? '' }), 'info');
			refreshShell(); // a new level takes supply: the header bar must follow
		} else if (res.levelup_blocked_message) showToast(res.levelup_blocked_message);
		await onupdate(id, res.tech ?? {}, res.leveled_up === true);
	}
</script>

<FlipCard
	kind="research"
	{picture}
	title={cardTitle(k.name, k.level, null)}
	sub={k.status === 'locked' ? k.required_desc : ''}
	dim={k.status === 'locked'}
	actions={open ? buttons : undefined}
>
	{#snippet front()}
		{#if open}
			<div class="card-fact" style:--tone="var(--kind-research)">
				<span>{t('techtree.preview_bonus_label')}</span>
				{#if preview}
					<strong>{k.rough_progress_label ?? t('knowledge.progress_none')}</strong>
				{:else}
					<span class="card-track" aria-hidden="true"><span style:width="{Math.min(100, (k.ap_spend / k.ap_for_levelup) * 100)}%"></span></span>
					<strong>{k.ap_spend} / {k.ap_for_levelup} AP</strong>
				{/if}
			</div>
			{#if !preview && k.ap_cap}<p class="card-note">{k.ap_cap.remaining > 0 ? t('techtree.knowledge_ap_cap_today', { left: k.ap_cap.remaining }) : t('techtree.knowledge_ap_cap_none')}</p>{/if}
		{/if}
		<EntityInfo
			self={k.name}
			description={k.effects?.length ? '' : k.description}
			level={k.level}
			showLevel={false}
			gains={{ effects: k.effects, unlocks_next: k.unlocks_next }}
		/>
	{/snippet}

	<EntityInfo self={k.name} description={k.description} required={k.required_list} level={k.level} maxLevel={k.max_level} gains={k} />
	{#if open}
		<div class="knowledge-progress">
			<KnowledgeSteps level={k.level} progress={k.rough_progress}>
				{#if preview}
					<p><ResText text={t(labBroken ? 'techtree.preview_lab_broken' : 'techtree.preview_lab_adds')} /></p>
				{:else}
					<p class="knowledge-exact"><strong>{k.ap_spend} / {k.ap_for_levelup}</strong> AP</p>
					{#if k.ap_cap}
						<p>{k.ap_cap.remaining > 0 ? t('techtree.knowledge_ap_cap_today', { left: k.ap_cap.remaining }) : t('techtree.knowledge_ap_cap_none')}</p>
					{/if}
					{#if ap <= 0}<p>{t('techtree.hint_no_research_ap')}</p>{/if}
				{/if}
			</KnowledgeSteps>
		</div>
	{/if}
</FlipCard>

{#snippet buttons()}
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
{/snippet}

<style>
	.knowledge-progress {
		margin-top: 0.8rem;
	}
	.knowledge-exact strong {
		font-size: 1.15rem;
		color: var(--color-text-primary);
	}
</style>
