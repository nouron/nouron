<script lang="ts">
	// "So funktioniert ein Run": the rules of a run as four cards to swipe through, on the lobby only.
	import { Carousel } from '#lib/carousel.svelte.ts';
	import ResText from '#lib/components/ResText.svelte';
	import { locale, t } from '#lib/i18n.ts';

	let { rules, open }: { rules: Record<'sols' | 'deadline' | 'trust' | 'debt', number>; open: boolean } = $props();

	const CARDS = [
		{ key: 'colony', picture: 'command-center' },
		{ key: 'sol', picture: 'harvester' },
		{ key: 'phases', picture: 'uplink-station' },
		{ key: 'fail', picture: 'infirmary' }
	];
	const carousel = new Carousel(CARDS.length);
	const numbers = $derived({ ...rules, debt: rules.debt.toLocaleString(locale) });
</script>

<details class="run-guide" {open}>
	<summary>{t('lobby.guide_title')}</summary>
	<div class="carousel-wrapper" {@attach carousel.attach}>
		<button class="carousel-arrow" onclick={carousel.prev} disabled={carousel.index === 0} aria-label={t('lobby.guide_prev')}>&#8249;</button>
		<!-- svelte-ignore a11y_no_static_element_interactions (swipe is a touch shortcut; arrows and dots stay usable) -->
		<div class="carousel-viewport" ontouchstart={carousel.touchstart} ontouchmove={carousel.touchmove} ontouchend={carousel.touchend}>
			<div class="carousel-track" style={carousel.trackStyle}>
				{#each CARDS as card (card.key)}
					<article class="guide-card">
						<div class="picture"><img src="/img/buildings/{card.picture}.webp" alt="" /></div>
						<h3>{t(`lobby.guide_${card.key}_title`)}</h3>
						<p><ResText text={t(`lobby.guide_${card.key}_text`, numbers)} /></p>
					</article>
				{/each}
			</div>
		</div>
		<button class="carousel-arrow" onclick={carousel.next} disabled={carousel.index === carousel.count - 1} aria-label={t('lobby.guide_next')}>&#8250;</button>
	</div>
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
</details>

<style>
	.run-guide {
		margin-top: 1.75rem;
	}
	summary {
		min-height: 44px;
		align-content: center;
		cursor: pointer;
		font-size: var(--text-h3-size, 1.1rem);
		font-weight: var(--text-h3-weight, 600);
	}
	/* Beside the picture (11rem high), not over the title. */
	.carousel-wrapper > .carousel-arrow {
		top: calc(5.5rem - 22px);
	}
	.guide-card {
		flex: none;
		box-sizing: border-box;
		width: var(--slide-w);
		background: #fff;
		border: 1px solid #c0c0d8;
		border-radius: 6px;
		overflow: hidden;
	}
	/* Same picture area as the info cards: the drawing on grey ground. */
	.picture {
		height: 11rem;
		background: #f0f0f2;
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		mix-blend-mode: multiply;
	}
	h3 {
		margin: 1rem 1.25rem 0.5rem;
		font-size: 1.15rem;
		font-weight: 600;
	}
	p {
		margin: 0 1.25rem 1.25rem;
		font-size: 0.9rem;
		line-height: 1.55;
		white-space: pre-line;
		color: var(--color-text-secondary, #6b6b78);
	}
</style>
