<script lang="ts" module>
	import type { ActionResult, Building, ColonyData, Tile } from '#lib/colony.ts';
	import { api } from '#lib/stores/api.ts';
	import { t } from '#lib/i18n.ts';
	import { toneOf } from '#lib/components/ConditionBar.svelte';

	export const isPlaced = (b: Building, data: ColonyData) =>
		b.building_id === data.ccBuildingId || (b.tile_x !== null && b.tile_y !== null);

	/** The map colours its labels with it too. */
	export function conditionTone(b: Building | null, data: ColonyData | null) {
		if (!b || b.level < 1 || !data) return 'neutral';
		return toneOf(b.status_points / (b.max_status_points ?? 20), data);
	}

	/** POST an action; a broken rule comes back as {ok:false, error, message}. */
	export const post = (path: string, body: object): Promise<ActionResult> =>
		api<ActionResult>(path, { method: 'POST', body, allowError: true }).catch(() => ({
			ok: false,
			message: t('colony.network_error')
		}));
</script>

<script lang="ts">
	// The card of one placed building, in the colony and in the techtree: condition and progress on the front, the facts and
	// everything to do on it (repair, level up, tear down) on the back. What needs the map comes in as snippets.
	import '#lib/styles/colony-shared.css';
	import '#lib/styles/building-card.css';
	import type { Snippet } from 'svelte';
	import ApUpgradeButton from '#lib/components/ApUpgradeButton.svelte';
	import ConditionBar from '#lib/components/ConditionBar.svelte';
	import EntityInfo from '#lib/components/EntityInfo.svelte';
	import FlipCard from '#lib/components/FlipCard.svelte';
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
		actions: extra,
		more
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
		/** Rarer buttons, on the back. */
		more?: Snippet;
	} = $props();

	let leveldownOf = $state<Building | null>(null);
	let repairHover = $state(false);

	const canRepair = (b: Building) => b.level >= 1 && b.status_points < (b.max_status_points ?? 20);
	// One click restores repair_sp status points (fewer near the maximum, AP scale 2026-11-13 §6).
	const repairSp = (b: Building) => Math.max(1, b.repair_sp ?? 1);
	const repairStepPct = (b: Building) => Math.round((repairSp(b) * 100) / (b.max_status_points ?? 20));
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

<FlipCard
	kind="building"
	picture={b.image_slug && `/img/buildings/${b.image_slug}.webp`}
	title={cardTitle(b.label, b.level, b.tier_label)}
	sub={b.level === 0 ? t('colony.under_construction') : b.in_transit ? t('colony.harvester_in_transit') : ''}
	tabs={data.buildings
		.filter((x) => x.building_id === b.building_id && isPlaced(x, data))
		.sort((x, y) => x.instance_id - y.instance_id)
		.map((x) => ({ id: x.instance_id, label: t('techtree.instance_tab', { n: x.instance_id }) }))}
	tab={b.instance_id}
	ontab={oninstance}
	{more}
>
	{#snippet front()}
		{#if b.level >= 1}
			<div class="card-fact"><span>{t('colony.condition_label')}</span>{@render conditionBar()}<strong>{Math.floor(b.status_points)} / {b.max_status_points ?? 20}</strong></div>
		{/if}
		{#if canLevelUp(b) && b.ap_spend > 0}
			<div class="card-fact">
				<span>{t('techtree.preview_bonus_label')}</span>
				<span class="card-track" aria-hidden="true"><span style:width="{Math.min(100, (b.ap_spend / b.ap_for_levelup) * 100)}%"></span></span>
				<strong>{b.ap_spend} / {b.ap_for_levelup} AP</strong>
			</div>
		{/if}
		{#if isBroken(b)}<p class="building-card__broken">{t('colony.building_broken_hint')}</p>{/if}
		<EntityInfo level={b.level} showLevel={false} colonists={b.workplaces ?? 0} gains={{ effects: b.effects, unlocks_next: b.unlocks_next }} rows={fieldRows} />
	{/snippet}

	{#if b.level === 0}<div class="building-card__site">{t('colony.under_construction')}{@render teardown()}</div>{/if}
	<EntityInfo
		self={b.label}
		description={b.description}
		required={b.required_list ?? []}
		colonists={b.workplaces ?? 0}
		level={b.level}
		maxLevel={b.max_level}
		gains={b}
		levelAction={teardown}
		{conditionBar}
		{rows}
	/>
	{#if canLevelUp(b) && b.first_level_prepaid}
		<p class="building-card__note">{t('colony.first_level_prepaid')}</p>
	{/if}

	{#snippet actions()}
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
	{@render extra?.()}
	{/snippet}
</FlipCard>

{#snippet teardown()}
	<!-- Rückbau: free of charge (no AP chip), always confirmed in the dialog. -->
	{#if canLeveldown(b)}
		<button type="button" class="building-card__teardown plain" onclick={() => (leveldownOf = b)}
			>{b.level === 0 ? t('colony.leveldown_cancel_construction') : t('colony.leveldown')}</button
		>
	{/if}
{/snippet}
{#snippet conditionBar()}
	<ConditionBar points={b.status_points} max={b.max_status_points ?? 20} limits={data} ghost={ok && repairHover ? repairSp(b) : 0} />
{/snippet}
<!-- What the field holds: a find, the harvester's deposit. -->
{#snippet fieldRows()}
	{#if tile?.find}
		<div>
			<dt>{t(tile.find.res === 'CO' ? 'colony.find_contents' : 'colony.find_label')}</dt>
			<dd>
				{#if tile.find.false}{t('colony.find_false_notice')}{:else}<Res plain res={tile.find.res === 'CO' ? 'Co' : 'Rg'} amount={tile.find.left} />{#if tile.find.left < tile.find.total}{` / ${tile.find.total}`}{/if}{/if}
			</dd>
		</div>
	{/if}
	{#if tile?.regolith_per_sol !== undefined}
		<div>
			<dt>{t('colony.harvester_yield_label')}</dt>
			<dd><Res plain res="RG" amount={tile.regolith_per_sol} /></dd>
		</div>
	{/if}
	{#if tile?.regolith_remaining !== undefined}
		<div class="building-card__deposit">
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
{#snippet rows()}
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
	{@render fieldRows()}
{/snippet}

{#if leveldownOf}
	<LeveldownDialog building={leveldownOf} label={leveldownOf.label} onclose={() => (leveldownOf = null)} ondone={leveldownDone} />
{/if}
