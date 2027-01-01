<script lang="ts">
	// What can be done about a find: the reason or terms, then the button. For the open field and the building card.
	import Res from '#lib/components/Res.svelte';
	import ResText from '#lib/components/ResText.svelte';
	import { t } from '#lib/i18n.ts';
	import type { Tile } from '#lib/colony.ts';

	let {
		tile,
		flightShortfall,
		onsalvage,
		onflight
	}: {
		tile: Tile;
		flightShortfall: (tile: Tile) => string | null;
		onsalvage: (tile: Tile) => void;
		onflight: (tile: Tile) => void;
	} = $props();

	const action = $derived(tile.find?.false ? null : tile.find?.action);
	const shortfall = $derived(action?.costs ? flightShortfall(tile) : null);
	const flies = $derived(action?.action === 'flight');
</script>

{#if action}
	<p class="find-reason"><ResText text={action.text ?? ''} /></p>
	{#if shortfall}<p class="find-reason">{shortfall}</p>{/if}
	{#if action.costs}
		<button type="button" class="tile-action-btn" onclick={() => (flies ? onflight : onsalvage)(tile)} disabled={shortfall !== null}>
			<span class="tile-action-btn__body">{t('colony.find_salvage')}</span>
			{#if action.costs.organika > 0}<Res res="Or" amount={action.costs.organika} />{/if}
			<span class="ap-chip ap-cost-chip ap-chip--nav" aria-hidden="true">{action.costs.ap_cost} AP</span>
		</button>
	{/if}
{/if}
