<script lang="ts">
	// The card of one ship, in its hangar bay and in the techtree: condition or whereabouts, its missions, dispatch and repair
	// on the front; data, recall and ordering another one on the back.
	import '#lib/styles/hangar.css';
	import type { Snippet } from 'svelte';
	import ConditionBar from '#lib/components/ConditionBar.svelte';
	import EntityInfo from '#lib/components/EntityInfo.svelte';
	import FlipCard from '#lib/components/FlipCard.svelte';
	import { SHIP_KEY, bayLabel, fail, post, shipLabel, type HangarData, type Result, type Ship } from '#lib/hangar.ts';
	import { showToast } from '#lib/stores/toast.ts';
	import { t } from '#lib/i18n.ts';

	let {
		ship,
		bay,
		data,
		bays = [],
		onbay,
		onmissions,
		onapply,
		more: extra
	}: {
		ship: Ship;
		bay: number;
		data: HangarData;
		/** Techtree: the bays of all ships of this type, one tab each. */
		bays?: number[];
		onbay?: (bay: number) => void;
		/** Open the mission dialog for this bay. */
		onmissions: (bay: number) => void;
		/** An action went through: load the new state. */
		onapply: (res: Result) => unknown;
		/** Rarer buttons, on the back. */
		more?: Snippet;
	} = $props();

	let loading = $state(false);
	const name = $derived(shipLabel(ship.name));
	const key = $derived(SHIP_KEY[ship.ship_id]);

	async function act(action: 'recall' | 'repair') {
		loading = true;
		const res = await post(`/colony/hangar/${bay}/${action}`);
		loading = false;
		if (!res.ok) return void showToast(fail(res));
		await onapply(res);
	}
</script>

<FlipCard
	kind="ship"
	picture={key && `/img/ships/${key}.webp`}
	title={name}
	dim={ship.ship_state !== 'docked'}
	tabs={bays.map((b) => ({ id: b, label: bayLabel(b) }))}
	tab={bay}
	ontab={onbay}
	actions={ship.ship_state === 'docked' ? main : undefined}
	more={ship.ship_state === 'dispatched' || extra ? rare : undefined}
>
	{#snippet front()}
		{#if ship.ship_state === 'docked'}
			<div class="card-fact">
				<span>{t('colony.condition_label')}</span>
				<ConditionBar points={ship.status_points} max={data.maxShipStatus} limits={data} />
				<strong>{ship.status_points} / {data.maxShipStatus}</strong>
			</div>
			<!-- Inactive (GDD §7): hangar below the ship class, no mission start. -->
			{#if ship.inactive}<p class="hangar-training-lock"><i class="bi bi-lock-fill" aria-hidden="true"></i> {ship.inactive_reason}</p>{/if}
		{:else if ship.ship_state === 'building'}
			<div class="card-fact">
				<span class="hangar-status-chip hangar-status-chip--building">{t('colony.hangar_delivery_pending')}</span>
				<!-- Docked when the Sol with this tick ends; the header shows Sol = tick + 1. -->
				{#if ship.deliver_at_tick != null}<strong>Sol {ship.deliver_at_tick + 1}</strong>{/if}
			</div>
		{:else}
			<div class="card-fact">
				<span class="hangar-status-chip hangar-status-chip--dispatched">{t('colony.hangar_in_transit')}</span>
				{#if ship.active_mission}<strong>{ship.active_mission.mission_name}</strong>{/if}
			</div>
			<!-- Home when the Sol with this tick begins; the header shows Sol = tick + 1. -->
			{#if ship.active_mission}<p class="card-caption__sub">{t('missions.return_label', { sol: ship.active_mission.return_tick + 1 })}</p>{/if}
		{/if}
		<EntityInfo gains={{ unlocks_now: ship.unlocks_now }} words={{ opened: t('techtree.detail_ship_flights') }} {rows} />
	{/snippet}

	<EntityInfo
		self={name}
		description={ship.description}
		gains={ship}
		words={{ once: t('techtree.detail_ship_facts'), opened: t('techtree.detail_ship_flights') }}
		{rows}
	/>
</FlipCard>

{#snippet rows()}
	{#if ship.salvage}
		<div>
			<dt>{t('techtree.detail_ship_salvage')}</dt>
			<dd>{ship.salvage}</dd>
		</div>
	{/if}
{/snippet}

{#snippet rare()}
	{#if ship.ship_state === 'dispatched'}
		<button class="btn-hangar-action btn-hangar-action--danger" onclick={() => act('recall')} disabled={loading}>
			<span>{loading ? '…' : t('colony.hangar_recall')}</span>
		</button>
	{/if}
	{@render extra?.()}
{/snippet}

{#snippet main()}
	<button
		class="btn-hangar-action btn-hangar-action--secondary"
		onclick={() => act('repair')}
		disabled={loading || data.broken || ship.status_points >= data.maxShipStatus}
	>
		{t('colony.hangar_repair')}
		<span class="ap-chip ap-cost-chip ap-chip--build" aria-hidden="true">1 AP</span>
	</button>
	<button class="btn-hangar-action" onclick={() => onmissions(bay)} disabled={loading || ship.inactive || data.broken}>
		{t('colony.hangar_dispatch')}
	</button>
{/snippet}
