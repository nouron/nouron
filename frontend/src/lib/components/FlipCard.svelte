<script lang="ts">
	// The card of a building, a knowledge, a ship or an advisor: the front is enough to play with (picture on top, the facts
	// that matter, the main buttons), a tap turns it over to all details and the rarer actions (owner 2027-01-01).
	import '#lib/styles/flipcard.css';
	import { tick, type Snippet } from 'svelte';
	import { t } from '#lib/i18n.ts';

	let {
		kind,
		picture,
		title,
		sub = '',
		dim = false,
		portrait = false,
		back = $bindable(false),
		front,
		tabs = [],
		tab = null,
		ontab,
		children,
		actions,
		more
	}: {
		/** Colour of the bar before the name (controls.css). */
		kind: 'building' | 'research' | 'ship' | 'personell';
		picture: string | null | undefined;
		title: string;
		sub?: string | null;
		/** Not unlocked or not here: the picture steps back. */
		dim?: boolean;
		/** An upright portrait: gets more height than the other pictures. */
		portrait?: boolean;
		back?: boolean;
		/** Key facts under the name. */
		front?: Snippet;
		/** Several of a kind (buildings, ships): one tab each, on both sides. */
		tabs?: { id: number; label: string }[];
		tab?: number | null;
		ontab?: (id: number) => void;
		/** All facts, on the back. */
		children: Snippet;
		/** Main buttons, on the front. */
		actions?: Snippet;
		/** Rarer buttons, on the back. */
		more?: Snippet;
	} = $props();

	let card = $state<HTMLElement>();

	/** The face that turns away becomes inert, so the keyboard focus moves along. */
	async function turn(toBack: boolean) {
		const hadFocus = card?.contains(document.activeElement);
		back = toBack;
		if (!hadFocus) return;
		await tick();
		card?.querySelector<HTMLElement>(toBack ? '.advisor-flipback' : '.advisor-face__hint')?.focus({ preventScroll: true });
	}
	// A tap anywhere turns the card; its own buttons keep their job.
	const free = (e: MouseEvent) => !(e.target as HTMLElement).closest('button, a, input, select, label, dialog, [popover]');

	// With many tabs the row scrolls: keep the open one in view.
	const keepOpenTab = (bar: HTMLElement) => {
		void tab;
		const active = bar.querySelector<HTMLElement>('.plain-tab--active');
		if (active) bar.scrollLeft = active.offsetLeft - bar.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2;
	};
</script>

{#snippet tabRow()}
	{#if tabs.length > 1}
		<div {@attach keepOpenTab} class="tab-bar flip-card__tabs" role="group" aria-label={t('techtree.instance_tabs')}>
			{#each tabs as i (i.id)}
				<button
					type="button"
					class="plain-tab"
					class:plain-tab--active={i.id === tab}
					aria-pressed={i.id === tab}
					onclick={() => ontab?.(i.id)}>{i.label}</button
				>
			{/each}
		</div>
	{/if}
{/snippet}

<div class="flip-card" bind:this={card}>
	<div class="advisor-flip" class:advisor-flip--back={back}>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (keyboard users get the corner button) -->
		<div class="advisor-face advisor-face--front" inert={back} onclick={(e) => free(e) && turn(true)}>
			<button type="button" class="advisor-face__hint plain" aria-label={t('advisors.ui_flip_details', { name: title })} onclick={() => turn(true)}>
				{t('advisors.ui_flip_to_back')}
				<i class="bi bi-arrow-repeat" aria-hidden="true"></i>
			</button>
			<div class="flip-card__picture" class:flip-card__picture--dim={dim} class:flip-card__picture--portrait={portrait} class:flip-card__picture--soft={kind === 'building'}>
				{#if picture}<img src={picture} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
			</div>
			<div class="flip-card__head">
				<h3 class="card-caption__title kind-mark" style:--kind="var(--kind-{kind})">{title}</h3>
				{#if sub}<p class="card-caption__sub">{sub}</p>{/if}
			</div>
			{@render tabRow()}
			<div class="flip-card__front">{@render front?.()}</div>
			{#if actions}<div class="flip-card__actions">{@render actions()}</div>{/if}
		</div>

		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the corner button turns it back by keyboard) -->
		<div class="advisor-face advisor-face--back" inert={!back} onclick={(e) => free(e) && turn(false)}>
			{#if picture}<div class="advisor-ghost flip-card__ghost" style:background-image="url('{picture}')"></div>{/if}
			<button class="advisor-flipback plain" type="button" aria-label={t('advisors.ui_flip_back', { name: title })} onclick={() => turn(false)}>
				{t('advisors.ui_flip_to_front')}
				<i class="bi bi-arrow-repeat" aria-hidden="true"></i>
			</button>
			<div class="flip-card__back">
				<h3 class="card-caption__title kind-mark flip-card__name" style:--kind="var(--kind-{kind})">{title}</h3>
				{@render tabRow()}
				<div class="flip-card__info">{@render children()}</div>
				{#if more}<div class="flip-card__actions">{@render more()}</div>{/if}
			</div>
		</div>
	</div>
</div>

<style>
	.flip-card {
		position: relative;
		height: 100%;
		min-height: 0;
		perspective: 2400px;
	}
	.advisor-face {
		cursor: pointer;
		-webkit-tap-highlight-color: transparent; /* no blue flash over the whole card */
	}
	.advisor-face--front {
		justify-content: flex-start;
		background: #fff;
	}
	/* The picture takes the upper part and is the first to give way on a short card. Always the whole picture, never a crop;
	   `multiply` drops its white ground, so no box shows on the card. */
	.flip-card__picture {
		flex: 1000 1000 36%; /* takes the room the facts leave */
		min-height: 4.5rem;
		max-height: 50%;
		padding: 0.6rem 0.75rem 0;
	}
	.flip-card__picture--portrait {
		flex-basis: 50%;
		max-height: 56%;
	}
	.flip-card__picture img {
		display: block;
		height: 100%;
		max-width: 100%;
		margin-inline: auto;
		object-fit: contain;
		mix-blend-mode: multiply;
	}
	/* Drawings with ground up to their edge run out softly instead of ending in a hard line. */
	.flip-card__picture--soft img {
		mask:
			linear-gradient(to right, transparent, #000 14%, #000 86%, transparent),
			linear-gradient(to bottom, transparent, #000 6%, #000 86%, transparent);
		mask-composite: intersect;
	}
	.flip-card__picture--portrait img {
		mask:
			linear-gradient(to right, transparent, #000 6%, #000 94%, transparent),
			linear-gradient(to bottom, #000 78%, transparent);
		mask-composite: intersect;
	}
	.flip-card__picture--dim img {
		opacity: 0.35;
	}
	/* Scan line over the whole card, on both faces, behind the buttons (controls.css holds the motion). */
	.advisor-face::after {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		z-index: 1;
		height: 2px;
		background: #c4c4ce;
		opacity: 0;
		pointer-events: none;
		animation: advisor-scan 7s linear infinite;
	}
	.flip-card__head {
		flex: none;
		padding: 0.5rem 1rem 0.4rem;
	}
	.flip-card__front {
		flex: 1 1 auto;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.4rem 1rem 0.5rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.flip-card__front > :global(*) {
		flex: none;
	}
	/* A short card: the picture needs the room, the description stands on the back. */
	@media (max-height: 700px) {
		.flip-card__front :global(.entity-info__text) {
			display: none;
		}
	}
	/* One fact of the front: name, bar, number. */
	.flip-card__front :global(.card-fact) {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-text-secondary);
	}
	.flip-card__front :global(.card-fact > :first-child) {
		flex: 0 0 5.2rem;
	}
	.flip-card__front :global(.card-fact > strong) {
		flex: none;
		color: var(--color-text-primary);
	}
	.flip-card__front :global(.card-fact > .building-card__bar) {
		flex: 1;
	}
	.flip-card__front :global(.card-note) {
		margin: 0;
		font-size: 0.75rem;
		color: var(--color-text-secondary);
	}
	.flip-card__front :global(.card-track) {
		flex: 1;
		height: 8px;
		overflow: hidden;
		background: var(--color-border);
	}
	.flip-card__front :global(.card-track > span) {
		display: block;
		height: 100%;
		background: var(--tone, var(--color-accent));
		transition: width 0.3s;
	}
	.flip-card__ghost {
		background-size: contain;
		background-position: center;
	}
	.flip-card__back {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.flip-card__name {
		padding: 1rem 7rem 0.5rem 1rem; /* clear of the corner button */
		overflow-wrap: anywhere; /* long knowledge names on narrow phones */
		hyphens: auto;
		font-size: 1.15rem;
	}
	.flip-card__tabs {
		flex: none;
		margin: 0;
		overflow-x: auto;
	}
	.flip-card__tabs .plain-tab {
		flex: 1 0 3.25rem;
		padding: 0 var(--space-xs);
		white-space: nowrap;
	}
	/* The facts scroll if they must, the buttons stay at the bottom. */
	.flip-card__info {
		flex: 1;
		min-height: 0;
		padding: 0.4rem 1rem 0.6rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.flip-card__actions {
		position: relative;
		z-index: 2; /* above the scan line */
		flex: none;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.5rem 1rem 1rem;
	}
	.flip-card__actions > :global(*) {
		margin: 0;
	}
</style>
