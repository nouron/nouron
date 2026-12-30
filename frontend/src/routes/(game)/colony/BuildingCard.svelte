<script lang="ts" module>
	import type { ActionResult, Building, ColonyData, Tile } from './types.ts';
	import { api } from '#lib/stores/api.ts';
	import { t } from '#lib/i18n.ts';

	export const isPlaced = (b: Building, data: ColonyData) =>
		b.building_id === data.ccBuildingId || (b.tile_x !== null && b.tile_y !== null);

	/** Same thresholds as in an encounter (game.encounter.*); the map colours its labels with it too. */
	export function conditionTone(b: Building | null, data: ColonyData | null) {
		if (!b || b.level < 1 || !data) return 'neutral';
		const pct = b.status_points / (b.max_status_points ?? 20);
		if (pct < data.criticalThresholdPct) return 'danger';
		if (pct < data.damagedThresholdPct) return 'warning';
		return 'neutral';
	}

	/** POST an action; a broken rule comes back as {ok:false, error, message}. */
	export const post = (path: string, body: object): Promise<ActionResult> =>
		api<ActionResult>(path, { method: 'POST', body, allowError: true }).catch(() => ({
			ok: false,
			message: t('colony.network_error')
		}));
</script>

<script lang="ts">
	// The card of one placed building with everything to do on it: repair, level up, tear down. What needs the map comes in as snippets.
	import '#lib/styles/colony-shared.css';
	import '#lib/styles/building-card.css';
	import type { Snippet } from 'svelte';
	import ApUpgradeButton from '#lib/components/ApUpgradeButton.svelte';
	import EntityCard from '#lib/components/EntityCard.svelte';
	import Res from '#lib/components/Res.svelte';
	import { cardTitle } from '#lib/cardTitle.ts';
	import { clickBatcher } from '#lib/js/clickBatch.ts';
	import { showToast } from '#lib/stores/toast.ts';
	import LeveldownDialog, { type LeveldownResult } from './LeveldownDialog.svelte';

	let {
		b,
		data,
		tile = null,
		oninstance,
		onapply,
		actions
	}: {
		b: Building;
		data: ColonyData;
		/** The field it stands on: what is left of the deposit, a find. */
		tile?: Tile | null;
		oninstance: (id: number) => void;
		/** An action went through: take over its answer. */
		onapply: (res: ActionResult) => Promise<unknown>;
		/** More buttons, below repair and upgrade. */
		actions?: Snippet;
	} = $props();

	let leveldownOf = $state<Building | null>(null);
	let repairHover = $state(false);

	const canRepair = (b: Building) => b.level >= 1 && b.status_points < (b.max_status_points ?? 20);
	// One click restores repair_sp status points (fewer near the maximum, AP scale 2026-11-13 §6).
	const repairSp = (b: Building) => Math.max(1, b.repair_sp ?? 1);
	const repairStepPct = (b: Building) => Math.round((repairSp(b) * 100) / (b.max_status_points ?? 20));
	// Segments the next click fills (ghost preview on hover).
	const repairGhost = (b: Building, i: number) => i > Math.floor(b.status_points) && i <= Math.floor(b.status_points) + repairSp(b);
	const canLevelUp = (b: Building | null) => !!b && (b.max_level === null || b.level < b.max_level);
	const canLeveldown = (b: Building) =>
		b.building_key !== 'building_harvester' &&
		(b.building_id === data.ccBuildingId ? b.level > 1 : b.tile_x !== null && b.tile_x !== undefined);

	const isBroken = (b: Building) => b.level === 1 && b.status_points <= 0;

	// CC level gate (mirror of BuildingService::ccLevelTooLow; the server stays the source of truth).
	function gateReason(b: Building): string | null {
		if (isBroken(b)) return t('colony.building_broken_hint');
		if (b.building_id === data.ccBuildingId) return null;
		const d = data;
		const cc = d.buildings.find((x) => x.building_id === d.ccBuildingId);
		const required = b.level + 1 - d.buildingCcLevelOffset;
		if ((cc ? cc.level : d.ccLevel) >= required) return null;
		return d.ccGateTemplate.replace(':level', String(required));
	}

	const ok = $derived(canRepair(b));
	const tone = $derived(conditionTone(b, data));

	// The cost rows repeat the buttons: they stay only while the card fits without scrolling.
	let info = $state<HTMLElement>();
	let room = $state(0);
	$effect(() => {
		void [b, tile, room];
		if (!info) return;
		info.classList.remove('building-card__info--tight');
		info.classList.toggle('building-card__info--tight', info.scrollHeight > info.clientHeight);
	});

	const fail = (res: { message?: string; error?: string }) => showToast(res.message ?? res.error ?? '', 'error');

	async function repair(b: Building) {
		const res = await post('/colony/building/repair', { building_id: b.building_id, instance_id: b.instance_id ?? 1 });
		if (res.ok) await onapply(res);
		else fail(res);
	}

	// Quick repeated clicks go out as one request with the AP count (clickBatcher).
	const investBatchers = new Map<string, () => void>();
	const latestBuilding = new Map<string, Building>();
	function investAp(b: Building) {
		const key = `${b.building_id}:${b.instance_id ?? 1}`;
		latestBuilding.set(key, b);
		let click = investBatchers.get(key);
		if (!click) {
			click = clickBatcher((n) => sendInvest(latestBuilding.get(key)!, n));
			investBatchers.set(key, click);
		}
		click();
	}

	async function sendInvest(b: Building, ap: number) {
		const res = await post('/colony/building/invest', { building_id: b.building_id, instance_id: b.instance_id ?? 1, ap });
		if (!res.ok) {
			if (res.error === 'building_ap_cap' && b.ap_cap) {
				// Server says today's allowance is gone: lock the bar without a reload.
				const cap = res.cap ?? b.ap_cap.cap;
				await onapply({ ok: true, building: { ...b, ap_cap: { cap, spent: cap, remaining: 0 } } });
			}
			let msg = res.message ?? res.error ?? '';
			if (res.error === 'resource_limit' && res.cost?.[3])
				msg += ` (${t('colony.regolith_needed', { needed: res.cost[3], have: data.regolith })})`;
			return showToast(msg, 'error');
		}
		if (res.ap_cap !== undefined && res.building) res.building.ap_cap = res.ap_cap;
		await onapply(res);
		if (res.leveled_up && res.building) showToast(`${t('colony.levelup_built')} ${res.building.label}`, 'info');
	}

	async function leveldownDone(res: LeveldownResult) {
		leveldownOf = null;
		if (!res.ok) return fail(res);
		await onapply(res as ActionResult);
		showToast(res.construction_cancelled ? t('colony.leveldown_cancelled_done') : t('colony.leveldown_done'), 'info');
	}
</script>

<div class="building-card">
	<div bind:this={info} bind:clientHeight={room} class="building-card__info">
		{#snippet teardown()}
			<!-- Rückbau: free of charge (no AP chip), always confirmed in the dialog. -->
			{#if canLeveldown(b)}
				<button type="button" class="building-card__teardown plain" onclick={() => (leveldownOf = b)}
					>{b.level === 0 ? t('colony.leveldown_cancel_construction') : t('colony.leveldown')}</button
				>
			{/if}
		{/snippet}
		{#snippet conditionBar()}
			{@const max = b.max_status_points ?? 20}
			{@const condition = `${t('colony.condition_label')}: ${Math.trunc(b.status_points)} / ${max}`}
			<div class="building-card__bar building-card__bar--{tone}" role="img" aria-label={condition} title={condition}>
				{#each Array.from({ length: max }, (_, k) => k + 1) as i (i)}
					<span
						class="btn-seg"
						class:btn-seg--filled={i <= b.status_points}
						class:btn-seg--ghost={ok && repairHover && repairGhost(b, i)}
					></span>
				{/each}
			</div>
		{/snippet}
		{#snippet rows()}
			{#if tile?.find}
				<div>
					<dt>{t(tile.find.res === 'CO' ? 'colony.find_contents' : 'colony.find_label')}</dt>
					<dd>
						{#if tile.find.false}{t('colony.find_false_notice')}{:else}<Res plain res={tile.find.res === 'CO' ? 'Co' : 'Rg'} amount={tile.find.left} />{#if tile.find.left < tile.find.total}{` / ${tile.find.total}`}{/if}{/if}
					</dd>
				</div>
			{/if}
			{#if canLevelUp(b) && (b.levelup_cost ?? 0) > 0 && b.ap_spend === 0}
				<div class="building-card__cost">
					<dt>{t('colony.levelup_cost_label')}</dt>
					<dd><Res plain res="RG" amount={b.levelup_cost} /></dd>
				</div>
			{/if}
			{#if b.level >= 1 && b.repair_cost > 0}
				<div class="building-card__cost">
					<dt>{t('colony.repair_cost_label')}</dt>
					<dd><Res plain res="RG" amount={b.repair_cost} /></dd>
				</div>
			{/if}
			{#if tile?.regolith_remaining !== undefined}
				<div>
					<dt>{t('colony.harvester_regolith_remaining_label')}</dt>
					<dd><Res plain res="RG" amount="{tile?.regolith_remaining} / {tile?.regolith_max}" /></dd>
				</div>
			{/if}
			{#if tile?.sols_remaining !== undefined && tile?.sols_remaining !== null}
				<div>
					<dt>{t('colony.harvester_sols_remaining_label')}</dt>
					<dd class:building-card__warn={tile.sols_remaining <= 3}>{t('colony.sols_remaining', { n: tile.sols_remaining })}</dd>
				</div>
			{/if}
		{/snippet}
		<EntityCard
			kind="building"
			picture={b.image_slug && `/img/buildings/${b.image_slug}.webp`}
			title={cardTitle(b.label, b.level, b.tier_label)}
			site={b.level === 0}
			instances={data.buildings
				.filter((x) => x.building_id === b.building_id && isPlaced(x, data))
				.sort((x, y) => x.instance_id - y.instance_id)}
			instance={b.instance_id}
			{oninstance}
			description={b.description}
			required={b.required_list ?? []}
			colonists={b.workplaces ?? 0}
			level={b.level}
			maxLevel={b.max_level}
			gains={b}
			siteAction={teardown}
			levelAction={teardown}
			{conditionBar}
			{rows}
		/>

		{#if canLevelUp(b) && b.first_level_prepaid}
			<p class="building-card__note">{t('colony.first_level_prepaid')}</p>
		{/if}
	</div>

	<div class="building-card__main">
		{#if b.level >= 1}
			<button
				class="tile-action-btn"
				aria-disabled={ok ? undefined : 'true'}
				title={ok ? undefined : t('colony.repair_full_tooltip')}
				onmouseenter={() => (repairHover = true)}
				onmouseleave={() => (repairHover = false)}
				onclick={() => ok && repair(b)}
			>
				<span class="tile-action-btn__body">{t('colony.repair')}{#if ok}&nbsp;+{repairStepPct(b)} %{/if}</span>
				{#if ok}
					<span class="tile-action-btn__costs">
						{#if b.repair_cost > 0}
							<Res plain res="RG" amount={b.repair_cost} class={b.repair_cost > data.regolith ? 'cost-chip--short' : ''} />
						{/if}
						<span class="ap-chip ap-cost-chip ap-chip--build">{data.repairAp} AP</span>
					</span>
				{/if}
			</button>
		{/if}
		{#if b.in_transit}
			<p class="tile-action-note">{t('colony.harvester_in_transit')}</p>
		{/if}
		{#if isBroken(b) && !canLevelUp(b)}
			<p class="tile-action-note">{t('colony.building_broken_hint')}</p>
		{/if}
		{#if canLevelUp(b)}
			<ApUpgradeButton
				row={b}
				label={b.ap_spend === 0
					? t('colony.levelup_start', { level: b.level + 1, ap: b.ap_for_levelup })
					: `${t('colony.invest_ap')} ${b.ap_spend}/${b.ap_for_levelup}`}
				secondary={canRepair(b)}
				gateReason={gateReason(b)}
				rg={b.ap_spend === 0 ? (b.levelup_cost ?? 0) : 0}
				regolith={data.regolith}
				onclick={() => investAp(b)}
			/>
		{/if}
		{@render actions?.()}
	</div>
</div>

{#if leveldownOf}
	<LeveldownDialog building={leveldownOf} label={leveldownOf.label} onclose={() => (leveldownOf = null)} ondone={leveldownDone} />
{/if}
