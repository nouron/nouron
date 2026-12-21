<script lang="ts">
	// The facts of a building, knowledge or ship card. One component for every place the card opens (colony, techtree),
	// so the same thing looks the same everywhere; only the action area below it differs by place.
	import Res from '#lib/components/Res.svelte';
	import Typed from '#lib/components/Typed.svelte';
	import { t } from '#lib/i18n.ts';

	export type EffectLine = { text?: string; chip?: { cls: string; abbr: string; value: string | number } };

	let {
		description = '',
		required = [],
		colonists = 0,
		level = null,
		maxLevel = null,
		condition = null,
		now = [],
		next = []
	}: {
		description?: string | null;
		required?: string[];
		colonists?: number;
		level?: number | null;
		maxLevel?: number | null;
		condition?: { sp: number; max: number } | null;
		now?: EffectLine[];
		next?: EffectLine[];
	} = $props();
</script>

{#snippet chips(lines: EffectLine[])}
	<ul class="entity-info__chips">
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

<div class="entity-info">
	{#if description}<p class="entity-info__text"><Typed text={description} /></p>{/if}

	{#if level !== null && level > 0}
		<dl class="entity-info__facts">
			<div>
				<dt>{t('techtree.detail_level')}</dt>
				<dd>{level}{maxLevel ? ` / ${maxLevel}` : ''}</dd>
			</div>
			{#if condition}
				<div>
					<dt>{t('colony.condition_label')}</dt>
					<dd>{condition.sp} / {condition.max}</dd>
				</div>
			{/if}
			{#if colonists > 0}
				<div>
					<dt>{t('colony.tile_colonists')}</dt>
					<dd><Res res="Sup" amount={colonists} /></dd>
				</div>
			{/if}
		</dl>
	{/if}

	{#if required.length}
		<div class="entity-info__row">
			<span class="entity-info__label">{t('techtree.detail_required')}</span>
			{@render chips(required.map((text) => ({ text })))}
		</div>
	{/if}
	{#if now.length}
		<div class="entity-info__row">
			<span class="entity-info__label">{t('techtree.detail_effects_current_level')}</span>
			{@render chips(now)}
		</div>
	{/if}
	{#if next.length}
		<div class="entity-info__row">
			<span class="entity-info__label">{t('techtree.detail_effects_next_level')}</span>
			{@render chips(next)}
		</div>
	{/if}
</div>

<style>
	.entity-info {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		min-width: 0;
	}
	.entity-info__text {
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--color-text-secondary, #6b6b78);
	}
	.entity-info__facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.5rem;
		margin: 0;
	}
	.entity-info__facts div {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.entity-info__label,
	.entity-info__facts dt {
		font-size: 0.64rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--color-text-secondary, #9a9aa4);
	}
	.entity-info__facts dd {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 600;
	}
	.entity-info__row {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.entity-info__chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.entity-info__chips :global(.res-chip) {
		white-space: normal;
	}
</style>
