<script lang="ts" module>
	export type ApRow = {
		cap_at_start?: boolean;
		ap_spend: number;
		ap_for_levelup: number;
		ap_cap?: { cap: number; spent: number; remaining: number } | null;
	};
</script>

<script lang="ts">
	import Res from '#lib/components/Res.svelte';
	// ONE upgrade button with a
	// segmented AP bar for the colony "Ausbauen" and the techtree knowledge level-up.
	import '#lib/styles/colony-shared.css'; // base .tile-action-btn look (was missing on screens that never load the colony styles, e.g. the hangar)
	import '#lib/styles/ap-upgrade-button.css';
	import '#lib/js/ap-bar.js';
	import { t } from '#lib/i18n.ts';

	let {
		row: rowProp,
		label,
		onclick,
		chip = 'build',
		blocked: extraBlocked = false,
		gateReason = null,
		rg = 0,
		regolith = 0,
		capTip = t('colony.ap_cap_tooltip'),
		tipId = 'ap-cap-tip',
		secondary = false,
		capAtStart = false
	}: {
		row: ApRow;
		label: string;
		onclick: () => void;
		chip?: 'build' | 'research';
		blocked?: boolean;
		gateReason?: string | null;
		rg?: number;
		regolith?: number;
		capTip?: string;
		tipId?: string;
		secondary?: boolean;
		capAtStart?: boolean;
	} = $props();

	// Knowledge shows its per-Sol allowance before the first AP too (see ap-bar.js cap_at_start).
	const row = $derived(capAtStart ? { ...rowProp, cap_at_start: true } : rowProp);

	const bar = (
		window as unknown as {
			NouronApBar: {
				apCapReached(r: ApRow): boolean;
				apCapTipApplies(r: ApRow): boolean;
				apBarLayout(r: ApRow): { rows: number; cols: number };
				apCapLimitPlace(r: ApRow): { left: number; row: number } | null;
				apSegClasses(r: ApRow, i: number): Record<string, boolean>;
			};
		}
	).NouronApBar;

	let hover = $state(false);
	const blocked = $derived(!!gateReason || bar.apCapReached(row) || extraBlocked);
	const capped = $derived(!gateReason && bar.apCapReached(row));
	const tipOn = $derived(!gateReason && !!capTip && bar.apCapTipApplies(row));
	const layout = $derived(bar.apBarLayout(row));
	const limit = $derived(bar.apCapLimitPlace(row));
</script>

{#if gateReason}<p class="ap-upgrade-reason" id={tipId}>{gateReason}</p>{/if}
<button
	class="tile-action-btn tile-action-btn--barred ap-upgrade-btn"
	class:tile-action-btn--secondary={secondary}
	class:tile-action-btn--hascap={tipOn}
	class:tile-action-btn--capped={blocked}
	style="--seg-rows: {layout.rows}"
	onmouseenter={() => (hover = true)}
	onmouseleave={() => (hover = false)}
	aria-disabled={blocked ? 'true' : undefined}
	aria-describedby={tipOn || gateReason ? tipId : undefined}
	onclick={() => !blocked && onclick()}
>
	<span class="tile-action-btn__body">
		<span class="tile-action-btn__main">{label}</span>
		{#if capped}<span class="ap-upgrade-btn__limit">{t('colony.ap_cap_reached')}</span>{/if}
	</span>
	<span class="tile-action-btn__costs">
		{#if rg > 0 && !capped}
			<Res plain res="RG" amount={rg} class={rg > regolith ? 'cost-chip--short' : ''} />
		{/if}
		{#if !capped}
			<span class="ap-chip ap-cost-chip ap-chip--{chip}">1 AP</span>
		{/if}
	</span>
	<span class="btn-segbar btn-segbar--ap" aria-hidden="true" style="--seg-cols: {layout.cols}">
		{#each Array.from({ length: row.ap_for_levelup }, (_, k) => k + 1) as i (i)}
			<span
				class={['btn-seg', bar.apSegClasses(row, i), { 'btn-seg--ghost': hover && i === row.ap_spend + 1 && !blocked }]}
			></span>
		{/each}
		{#if limit}
			<span class="btn-seg-limit" style="left: {limit.left}%; --limit-row: {limit.row}"></span>
		{/if}
	</span>
	{#if tipOn}<span id={tipId} class="tile-action-btn__tip" role="tooltip">{capTip}</span>{/if}
</button>
