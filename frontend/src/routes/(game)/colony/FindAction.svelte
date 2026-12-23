<script lang="ts">
	// What can be done about a find: the reason or terms, then the button. For the open field and the building card.
	import ResText from '#lib/components/ResText.svelte';
	import { t } from '#lib/i18n.ts';
	import type { Tile } from './types.ts';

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
	const shortfall = $derived(action?.action === 'flight' ? flightShortfall(tile) : null);
</script>

{#if action}
	<p class="find-reason"><ResText text={action.text ?? ''} /></p>
	{#if shortfall}<p class="find-reason">{shortfall}</p>{/if}
	{#if action.action === 'self_salvage'}
		<button type="button" class="tile-action-btn" onclick={() => onsalvage(tile)}>
			<span class="tile-action-btn__body">{t('colony.find_salvage')}</span>
			<span class="ap-chip ap-cost-chip ap-chip--nav" aria-hidden="true">{tile.find?.ap_total} AP</span>
		</button>
	{:else if action.action === 'flight'}
		<button type="button" class="tile-action-btn" onclick={() => onflight(tile)} disabled={shortfall !== null}>
			<span class="tile-action-btn__body">{t('colony.find_flight')}</span>
			<span class="ap-chip ap-cost-chip ap-chip--nav" aria-hidden="true">{action.costs?.ap_cost} AP</span>
		</button>
	{/if}
{/if}
