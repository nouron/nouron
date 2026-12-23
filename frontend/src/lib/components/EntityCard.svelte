<script lang="ts">
	// Head and facts of a building, knowledge or ship card, the same in the colony and in the techtree: picture, one tab
	// per instance of a building, name, facts. Only the actions below differ by place.
	import EntityInfo from '#lib/components/EntityInfo.svelte';
	import { t } from '#lib/i18n.ts';
	import type { ComponentProps, Snippet } from 'svelte';

	let {
		kind,
		picture,
		title,
		site = false,
		siteAction,
		instances = [],
		instance = null,
		oninstance,
		...facts
	}: {
		/** Colour of the bar before the name (controls.css). */
		kind: 'building' | 'research' | 'ship';
		picture: string | null | undefined;
		title: string;
		/** Placed, but not built yet. */
		site?: boolean;
		/** Quiet action in the site notice. */
		siteAction?: Snippet;
		/** All placed instances; with more than one, each gets a tab. */
		instances?: { instance_id: number }[];
		instance?: number | null;
		oninstance?: (id: number) => void;
	} & ComponentProps<typeof EntityInfo> = $props();

	// With many instances the row scrolls: keep the open tab in view.
	let tabs = $state<HTMLElement>();
	$effect(() => {
		void instance;
		const active = tabs?.querySelector<HTMLElement>('.plain-tab--active');
		if (tabs && active) tabs.scrollLeft = active.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
	});
</script>

<div class="building-detail-wrap">
	{#if picture}
		<div class="building-detail-img-wrap">
			<img
				class="building-detail-img"
				src={picture}
				alt=""
				onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')}
			/>
		</div>
	{/if}
	{#if instances.length > 1}
		<div bind:this={tabs} class="tab-bar instance-tabs" role="group" aria-label={t('techtree.instance_tabs')}>
			{#each instances as i (i.instance_id)}
				<button
					type="button"
					class="plain-tab"
					class:plain-tab--active={i.instance_id === instance}
					aria-pressed={i.instance_id === instance}
					onclick={() => oninstance?.(i.instance_id)}>{t('techtree.instance_tab', { n: i.instance_id })}</button
				>
			{/each}
		</div>
	{/if}
	<h3 class="card-caption__title entity-card__title kind-mark" style:--kind="var(--kind-{kind})">{title}</h3>
</div>
{#if site}<div class="entity-card__site">{t('colony.under_construction')}{@render siteAction?.()}</div>{/if}
<EntityInfo self={title} {...facts} />

<style>
	.building-detail-wrap {
		margin-bottom: 0.4rem;
	}
	.building-detail-img {
		display: block;
		width: 100%;
		height: 16dvh;
		object-fit: contain; /* the whole picture, never a crop */
	}
	@media (max-height: 780px) {
		.building-detail-img {
			height: 12dvh;
		}
	}
	.instance-tabs {
		margin: 0;
		overflow-x: auto;
	}
	.instance-tabs .plain-tab {
		flex: 1 0 3.25rem;
		padding: 0 var(--space-xs);
		white-space: nowrap;
	}
	.entity-card__title {
		margin-top: 0.6rem;
		font-size: 1.05rem;
		letter-spacing: 0.01em;
	}
	.entity-card__site {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 2rem;
		margin: 0 0 0.6rem;
		padding: 0 0.6rem;
		font-size: 0.75rem;
		font-weight: 700;
		color: #78350f;
		background: #fef3c7;
		border: 1px solid #fcd34d;
		border-radius: 4px;
	}
</style>
