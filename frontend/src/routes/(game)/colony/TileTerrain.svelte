<script lang="ts">
	import Res from '#lib/components/Res.svelte';
	import FindAction from './FindAction.svelte';
	// Zone status, terrain,
	// status chips, find card, resource bar.
	import { t } from '#lib/i18n.ts';
	import type { Tile } from '#lib/colony.ts';

	let {
		tile,
		tileTypeName,
		eventTypeName,
		flightShortfall,
		onsalvage,
		onflight
	}: {
		tile: Tile;
		tileTypeName: (type: string, detail?: boolean) => string;
		eventTypeName: (type: string) => string;
		flightShortfall: (tile: Tile) => string | null;
		onsalvage: (tile: Tile) => void;
		onflight: (tile: Tile) => void;
	} = $props();

	const resourcePct = $derived(tile.resource_max ? Math.round((tile.resource_amount / tile.resource_max) * 100) : 0);
</script>

<div class="tile-terrain">
	<div class="tile-status-chips">
		{#if tile.is_explored && !tile.is_deep_scanned && !tile.has_signal}
			<span class="chip chip--explored">{t('colony.chip_explored')}</span>
		{/if}
		{#if tile.is_explored && tile.has_signal}<span class="chip chip--signal">{t('colony.chip_signal')}</span>{/if}
		{#if tile.is_deep_scanned}<span class="chip chip--scanned">{t('colony.chip_scanned')}</span>{/if}
	</div>

	<div class="tile-zone-status">
		{#if tile.is_colony_zone}
			{#if tile.tile_type === 'terrain_hazard'}
				<p class="tile-zone-line">{t('colony.zone_blocked')}</p>
			{:else}
				<p class="tile-zone-line tile-zone-line--buildable">{t('colony.zone_buildable')}</p>
			{/if}
		{:else if tile.next_zone}
			<p class="tile-zone-line tile-zone-line--soon">{t('colony.zone_soon')}</p>
		{:else if tile.is_explored}
			<p class="tile-zone-line tile-zone-line--outside">{t('colony.zone_outside')}</p>
		{/if}
	</div>

	{#if tile.is_explored}
		{#if tile.tile_type !== 'terrain_empty' && tile.tile_type !== 'terrain_hazard'}
			<dl class="tile-dl">
				<div>
					<dt>{t('colony.terrain_label')}</dt>
					<dd>{tileTypeName(tile.tile_type, true)}</dd>
				</div>
			</dl>
		{/if}
		{#if tile.tile_type.startsWith('regolith_')}
			<p class="tile-terrain-hint tile-terrain-hint--regolith">{t('colony.hint_regolith_target')}</p>
		{:else if tile.tile_type === 'terrain_hazard'}
			<p class="tile-terrain-hint tile-terrain-hint--hazard">{t('colony.hint_hazard')}</p>
		{:else if tile.tile_type === 'terrain_impassable'}
			<p class="tile-terrain-hint tile-terrain-hint--impassable">{t('colony.hint_impassable')}</p>
		{/if}
	{/if}

	{#if tile.is_deep_scanned && tile.event_type}
		<dl class="tile-dl">
			<div>
				<dt>{t('colony.event_label')}</dt>
				<dd>{eventTypeName(tile.event_type)}</dd>
			</div>
		</dl>
	{/if}

	{#if tile.resource_max > 0 && tile.is_explored}
		<div class="tile-resource">
			<div class="tile-bar-group">
				<div class="tile-bar-label">
					<span>{t('colony.resource_regolith')}</span>
					<span>{tile.resource_amount} / {tile.resource_max}</span>
				</div>
				<div class="tile-bar-wrap">
					<div class="tile-bar tile-bar--resource" style="width:{resourcePct}%"></div>
				</div>
			</div>
		</div>
	{/if}

	{#if tile.find}
		<div class="find-card">
			{#if tile.find.false}
				<p class="find-card__false">{t('colony.find_false_notice')}</p>
			{:else}
				<dl class="tile-dl find-card__dl">
					<div>
						<dt>{t(tile.find.res === 'CO' ? 'colony.find_contents' : 'colony.find_label')}</dt>
						<dd><Res plain res={tile.find.res === 'CO' ? 'Co' : 'Rg'} amount={tile.find.left} />{#if tile.find.left < tile.find.total}{` / ${tile.find.total}`}{/if}</dd>
					</div>
				</dl>
				<FindAction {tile} {flightShortfall} {onsalvage} {onflight} />
			{/if}
		</div>
	{/if}
</div>
