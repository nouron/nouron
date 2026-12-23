<script lang="ts">
	// The one-time explanation of a screen as the first card of its carousel (replaces the banner that pushed the
	// content down). "Verstanden" confirms the hint visit_<screen>; the card then leaves the carousel for good.
	import Typed from '#lib/components/Typed.svelte';
	import { t } from '#lib/i18n.ts';
	import { dismissHint } from '#lib/stores/shell.ts';

	// The building the card is about; screens without one keep the symbol.
	const PICTURES: Record<string, string> = {
		cantina: 'cantina',
		hangar: 'hangar',
		techtree: 'sciencelab',
		advisors: 'command-center',
		nexusdb: 'uplink-station',
		supply_full: 'housing-complex'
	};

	let { screen, class: cls = '', ondismiss }: { screen: string; class?: string; ondismiss: () => void } = $props();

	function dismiss() {
		ondismiss();
		void dismissHint(`visit_${screen}`);
	}
</script>

<div class="{cls} info-card">
	<div class="info-card__icon" aria-hidden="true">
		{#if PICTURES[screen]}<img src="/img/buildings/{PICTURES[screen]}.webp" alt="" />{:else}ℹ{/if}
	</div>
	<h3 class="info-card__title">{t(`colony.first_visit_${screen}_title`)}</h3>
	<p class="info-card__text"><Typed text={t(`colony.first_visit_${screen}_text`)} names /></p>
	<button type="button" class="info-card__dismiss" onclick={dismiss}>{t('colony.first_visit_dismiss')}</button>
</div>

<style>
	.info-card {
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		background: #fff;
		border: 1px solid #c0c0d8;
		border-radius: 6px;
		overflow-y: auto;
	}
	/* Same picture area as the other cards: grey ground, the symbol where their drawing would be. */
	.info-card__icon {
		position: relative; /* the picture fills this box and never sizes it */
		flex: 0 1 11rem;
		min-height: 3rem;
		display: grid;
		place-items: center;
		background: #f0f0f2;
		color: var(--color-anthracite, #333);
		font-size: 4rem;
	}
	.info-card__icon img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
		mix-blend-mode: multiply;
	}
	.info-card__title,
	.info-card__text,
	.info-card__dismiss {
		margin-inline: 1.25rem;
	}
	.info-card__title {
		margin-block: 1rem 0.5rem;
		font-size: 1.15rem;
		font-weight: 600;
		letter-spacing: 0.03em;
	}
	.info-card__text {
		margin-block: 0 1rem;
		font-size: 0.9rem;
		line-height: 1.55;
		color: var(--color-text-secondary, #6b6b78);
	}
	.info-card__dismiss {
		min-height: 44px;
		margin-block: auto 1.25rem;
	}
</style>
