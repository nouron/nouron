<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	// The facts of a building, knowledge, ship, advisor or training card. One component for every place the card opens,
	// so the same thing looks the same everywhere; only the action area below it differs by place.
	import Res from '#lib/components/Res.svelte';
	import type { Snippet } from 'svelte';
	import Typed from '#lib/components/Typed.svelte';
	import { t } from '#lib/i18n.ts';

	export type Effect = { label: string; cls: string | null; now: string; gain: string };
	/** What a building, knowledge, advisor, ship or training gives: the total now, and what the next level adds. */
	export type Gains = {
		effects?: Effect[];
		unlocks_now?: string[];
		unlocks_next?: string[];
	};

	let {
		self = '',
		description = '',
		required = [],
		colonists = 0,
		level = null,
		maxLevel = null,
		showLevel = true,
		condition = null,
		gains = {},
		words = {},
		levelAction,
		conditionBar,
		rows
	}: {
		/** Title of the card: its own name is not marked in the description. */
		self?: string;
		description?: string | null;
		required?: string[];
		colonists?: number;
		level?: number | null;
		maxLevel?: number | null;
		/** An advisor's level is the rank, named in its own row. */
		showLevel?: boolean;
		condition?: { sp: number; max: number } | null;
		gains?: Gains;
		/** Other words over the effects and unlocks: `once` before the first level, `more` while a next one adds something. */
		words?: { once?: string; more?: string; opened?: string; opens?: string };
		/** Quiet action right after the level. */
		levelAction?: Snippet;
		/** Drawn condition instead of the number. */
		conditionBar?: Snippet;
		/** More rows (`<div><dt/><dd/></div>`), above the colonists. */
		rows?: Snippet;
	} = $props();

	const built = $derived(level !== null && level > 0);
	const heading = $derived(
		!built
			? (words.once ?? t('techtree.detail_effects_first'))
			: gains.effects?.some((e) => e.gain)
				? (words.more ?? t('techtree.detail_effects'))
				: t('techtree.detail_effects_last')
	);
</script>

{#snippet unlocks(label: string, names: string[])}
	<div class="entity-info__effects">
		<dt>{label}</dt>
		<dd><ResText text={names.join(', ')} /></dd>
	</div>
{/snippet}

<div class="entity-info">
	{#if description}<p class="entity-info__text"><Typed text={description} names except={self} /></p>{/if}

	<dl class="entity-info__facts">
		{#if built && showLevel}
			<div class="entity-info__state">
				<div>
					<dt>{t('techtree.detail_level')}</dt>
					<dd>{level}{maxLevel ? ` / ${maxLevel}` : ''}</dd>
					{#if levelAction}<dd>{@render levelAction()}</dd>{/if}
				</div>
				{#if conditionBar || condition}
					<div class:entity-info__condition={conditionBar}>
						<dt>{t('colony.condition_label')}</dt>
						<dd>{#if conditionBar}{@render conditionBar()}{:else if condition}{condition.sp} / {condition.max}{/if}</dd>
					</div>
				{/if}
			</div>
		{/if}
		{@render rows?.()}
		{#if built && colonists > 0}
			<div>
				<dt>{t('colony.tile_colonists')}</dt>
				<dd><Res plain res="Sup" amount={colonists} /></dd>
			</div>
		{/if}
		<!-- Once built they are met: no need to repeat them. -->
		{#if !built && required.length}
			<div>
				<dt>{t('techtree.detail_required')}</dt>
				<dd><ResText text={required.join(', ')} /></dd>
			</div>
		{/if}
		{#if gains.effects?.length}
			<div class="entity-info__gains">
				<p>{heading}</p>
				{#each gains.effects as e (e.label)}
					<div>
						<dt>{e.label}</dt>
						<dd>
							{#if e.cls}<Res plain res={e.cls} label="" amount={e.now} />{:else}{e.now}{/if}
							{#if e.gain}<span class="entity-info__gain">{built || e.now ? `(${e.gain})` : e.gain}</span>{/if}
						</dd>
					</div>
				{/each}
			</div>
		{/if}
		{#if gains.unlocks_now?.length}{@render unlocks(words.opened ?? t('techtree.detail_unlocked'), gains.unlocks_now)}{/if}
		{#if gains.unlocks_next?.length}
			{@render unlocks(words.opens ?? t('techtree.detail_unlocks_at', { level: (level ?? 0) + 1 }), gains.unlocks_next)}
		{/if}
	</dl>
</div>

<style>
	.entity-info {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		min-width: 0;
	}
	.entity-info__text {
		margin: 0;
		font-size: 0.82rem;
		line-height: 1.4;
		color: var(--color-text-secondary);
	}
	/* One line per fact: label left, value right. */
	.entity-info__facts {
		margin: 0;
	}
	.entity-info__facts:empty {
		display: none;
	}
	.entity-info__facts > :global(div) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.2rem 0;
		border-top: 1px solid var(--color-border);
	}
	.entity-info__facts :global(dt) {
		flex: none;
		font-size: 0.75rem;
		color: var(--color-text-secondary);
	}
	.entity-info__facts :global(dd) {
		margin: 0;
		min-width: 0;
		font-size: 0.8rem;
		font-weight: 600;
		line-height: 1.35;
		text-align: right;
	}
	/* A button in the row brings its own 44px. */
	.entity-info__facts > .entity-info__state:has(:global(button)) {
		padding: 0;
	}
	.entity-info__state > div {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.entity-info__state > .entity-info__condition {
		flex: 0 0 46%;
	}
	.entity-info__state dd {
		white-space: nowrap;
	}
	.entity-info__condition dd {
		flex: 1;
	}
	/* A short list stands beside its label, a long one below it over the full width. */
	.entity-info__facts > .entity-info__effects {
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.75rem;
	}
	.entity-info__effects dd {
		margin-left: auto;
		text-align: left;
		font-size: 0.75rem;
		font-weight: 400;
		color: var(--color-text-secondary);
	}
	/* Two short effects share a line; a long one takes its own. */
	.entity-info__facts > .entity-info__gains {
		flex-wrap: wrap;
		gap: 0.1rem 1.25rem;
	}
	.entity-info__gains > p {
		flex: 0 0 100%;
		margin: 0;
		font-size: 0.75rem;
		color: var(--color-text-secondary);
	}
	.entity-info__gains > div {
		flex: 1 1 40%;
		min-width: max-content;
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.entity-info__gains dd,
	.entity-info__gains dd :global(.res-plain),
	.entity-info__gains dd :global(.res-amount) {
		font-size: 0.75rem;
		font-weight: 600;
	}
	.entity-info__gains dd > .entity-info__gain {
		font-weight: 400;
		color: var(--color-text-secondary);
	}
</style>
