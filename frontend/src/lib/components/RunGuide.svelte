<script lang="ts">
	// "So funktioniert ein Run": the rules of a run as a popup with four cards to page through, on the lobby only.
	import { Carousel } from '#lib/carousel.svelte.ts';
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import ResText from '#lib/components/ResText.svelte';
	import { locale, t } from '#lib/i18n.ts';

	let {
		rules,
		open,
		onclose
	}: { rules: Record<'sols' | 'deadline' | 'trust' | 'debt', number>; open: boolean; onclose: () => void } = $props();

	const CARDS = [
		{ key: 'colony', picture: 'command-center' },
		{ key: 'sol', picture: 'harvester' },
		{ key: 'phases', picture: 'uplink-station' },
		{ key: 'fail', picture: 'infirmary' }
	];
	const carousel = new Carousel(CARDS.length);
	const numbers = $derived({ ...rules, debt: rules.debt.toLocaleString(locale) });

	// Before the cards are drawn, so they do not slide back from the last one read.
	$effect.pre(() => {
		if (open) carousel.goTo(0);
	});

	// The sheet closes on a swipe; here a swipe turns the page, so the sheet must not see it.
	function touchstart(e: TouchEvent) {
		e.stopPropagation();
		carousel.touchstart(e);
	}
</script>

<MobileSheet {open} title={t('lobby.guide_title')} {onclose} bodyClass="run-guide" card captioned fit bottom>
	<!-- svelte-ignore a11y_no_static_element_interactions (swipe is a touch shortcut; arrows and dots stay usable) -->
	<div
		class="deck"
		{@attach carousel.attach}
		ontouchstart={touchstart}
		ontouchmove={carousel.touchmove}
		ontouchend={carousel.touchend}
		ontouchcancel={carousel.touchend}
	>
		<div class="carousel-viewport">
			<div class="carousel-track" style={carousel.trackStyle}>
				{#each CARDS as card, i (card.key)}
					<article class="guide-card" inert={i !== carousel.index}>
						<img src="/img/buildings/{card.picture}.webp" alt="" />
						<h3>{t(`lobby.guide_${card.key}_title`)}</h3>
						{#each t(`lobby.guide_${card.key}_text`, numbers).split('\n') as line (line)}
							<p class:bullet={line.startsWith('•')}><ResText text={line} /></p>
						{/each}
					</article>
				{/each}
			</div>
		</div>
		<div class="card-actions">
			<div class="carousel-dots">
				{#each CARDS as card, i (card.key)}
					<button
						class="carousel-dot"
						class:carousel-dot--active={i === carousel.index}
						onclick={() => carousel.goTo(i)}
						aria-label={t(`lobby.guide_${card.key}_title`)}
					></button>
				{/each}
			</div>
			<div class="dialog-actions">
				<button class="carousel-arrow" onclick={carousel.prev} disabled={carousel.index === 0} aria-label={t('lobby.guide_prev')}>&#8249;</button>
				<button onclick={onclose}>{t('colony.sheet_close')}</button>
				<button class="carousel-arrow" onclick={carousel.next} disabled={carousel.index === carousel.count - 1} aria-label={t('lobby.guide_next')}>&#8250;</button>
			</div>
		</div>
	</div>
</MobileSheet>

<style>
	/* Dialog scrim of the design system (darker, blurred): the list of runs behind it is busy. */
	:global(.mobile-sheet.mobile-sheet--card:has(.run-guide) .mobile-sheet__scrim) {
		background: rgba(26, 26, 30, 0.55);
		backdrop-filter: blur(2px);
	}
	.deck {
		touch-action: pan-y;
	}
	.carousel-viewport {
		--slide-w: 100%; /* the card is the frame: one page fills it */
	}
	.guide-card {
		flex: none;
		box-sizing: border-box;
		width: var(--slide-w);
		padding: 1rem 1.25rem 0;
	}
	img {
		display: block;
		width: 100%;
		height: min(11rem, 20dvh); /* low phones: the longest text fits without scrolling */
		object-fit: contain;
	}
	h3 {
		margin: 0.75rem 0 0.5rem;
		font-size: 1.15rem;
		font-weight: 600;
		letter-spacing: 0.03em;
	}
	p {
		margin: 0 0 0.4rem;
		font-size: 0.9rem;
		line-height: 1.55;
		text-wrap: pretty;
		color: var(--color-text-secondary);
	}
	.bullet {
		padding-left: 0.8em;
		text-indent: -0.8em;
		text-wrap: balance; /* no amount alone on the second line */
	}
	.card-actions {
		margin-top: 0;
		padding-inline: 1.25rem;
		border-top: 0;
	}
	.carousel-dots,
	.dialog-actions {
		margin-top: 0;
	}
	.dialog-actions > .carousel-arrow {
		flex: none;
		padding: 0;
		font-size: 1.2rem;
	}
</style>
