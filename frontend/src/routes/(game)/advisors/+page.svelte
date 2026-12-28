<script lang="ts">
	import AdvisorCard, { type Slot, type Result } from '#lib/components/AdvisorCard.svelte';
	import InfoCard from '#lib/components/InfoCard.svelte';
	import '#lib/styles/advisors.css';
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { dismissHint, refreshShell, setAp, setHint, type Shell } from '#lib/stores/shell.ts';
	import { t } from '#lib/i18n.ts';
	import { Carousel } from '#lib/carousel.svelte.ts';

	type SlotInfo = { used: number; max: number; cc_level: number };
	let slots = $state<Slot[]>([]);
	let juniorUpkeep = $state(10);
	let loadError = $state('');
	// The first-visit explanation is the first card of the carousel until it is confirmed.
	let showInfo = $state(false);
	const off = $derived(showInfo ? 1 : 0);
	function dismissInfo() {
		showInfo = false;
		carousel.count -= 1;
	}
	const carousel = new Carousel(4);

	/** Apply a successful action: new slots, header resync (credits, AP, hint). */
	function apply(res: Result) {
		if (res.slots) slots = res.slots;
		if (res.apAvailable !== undefined) setAp(res.apAvailable);
		if ('activeHint' in res) setHint(res.activeHint as Shell['active_hint']);
		refreshShell();
	}

	// The hint bar links to the advisor who has advice.
	const wanted = $derived(page.url.searchParams.get('advisor'));
	$effect(() => {
		const i = slots.findIndex((s) => s.key === wanted);
		if (i >= 0) untrack(() => carousel.goTo(i + off));
	});

	// Advice counts as read once its card is in the middle.
	$effect(() => {
		const advice = slots[carousel.index - off]?.advice;
		if (!advice?.unread) return;
		advice.unread = false;
		void dismissHint(advice.key).then(refreshShell);
	});

	onMount(() => {
		api<{ slots: Slot[]; slotInfo: SlotInfo; junior_upkeep: number; first_visit?: boolean }>('/advisors')
			.then((d) => {
				slots = d.slots;
				juniorUpkeep = d.junior_upkeep;
				showInfo = d.first_visit ?? false;
				carousel.count = d.slots.length + (showInfo ? 1 : 0);
			})
			.catch((e) => {
				if (!(e instanceof ApiError && e.status === 401)) loadError = String(e.message ?? e);
			});
	});
</script>


{#if loadError}<p class="error load-error" role="alert">{loadError}</p>{/if}

<div class="advisors-page" {@attach carousel.attach}>
	<h1 class="sr-only">{t('advisors.ui_title')}</h1>

	<div class="carousel-wrapper">
		<button class="carousel-arrow" onclick={carousel.prev} disabled={carousel.index === 0} aria-label={t('advisors.ui_prev')}
			>&#8249;</button
		>

		<!-- svelte-ignore a11y_no_static_element_interactions (swipe is a touch shortcut; arrows and dots stay usable) -->
		<div
			class="carousel-viewport"
			ontouchstart={carousel.touchstart}
			ontouchmove={carousel.touchmove}
			ontouchend={carousel.touchend}
		>
			<div class="carousel-track" style={carousel.trackStyle}>
				{#if showInfo}
					<InfoCard screen="advisors" class="advisor-card {carousel.index === 0 ? 'advisor-card--current' : ''}" ondismiss={dismissInfo} />
				{/if}
				{#each slots as slot, i (slot.key)}
					<AdvisorCard {slot} current={i + off === carousel.index} {juniorUpkeep} onapply={apply} />
				{/each}
			</div>
		</div>

		<button
			class="carousel-arrow"
			onclick={carousel.next}
			disabled={carousel.index >= carousel.count - 1}
			aria-label={t('advisors.ui_next')}>&#8250;</button
		>
	</div>

	<!-- Pagination dots (mobile only, hidden on desktop via CSS) -->
	<div class="carousel-dots">
		{#if showInfo}
			<button class="carousel-dot" class:carousel-dot--active={carousel.index === 0} onclick={() => carousel.goTo(0)} aria-label={t('colony.first_visit_advisors_title')}></button>
		{/if}
		{#each slots as slot, i (slot.key)}
			<button
				class="carousel-dot"
				class:carousel-dot--active={i + off === carousel.index}
				onclick={() => carousel.goTo(i + off)}
				aria-label={slot.name}
			></button>
		{/each}
	</div>

</div>

<style>
	.load-error {
		padding: var(--space-md);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
