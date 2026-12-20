<script lang="ts">
	// Port of partials/encounter-notice-bar + partials/hint-bar.
	import '#lib/styles/hints.css';
	import { t } from '#lib/i18n.ts';
	import type { Shell } from '#lib/stores/shell.ts';

	let { s }: { s: Shell } = $props();

	type Hint = NonNullable<Shell['active_hint']>;
	let completed = $state<Hint | null>(null);
	let prev: Hint | null = null;
	let timer: ReturnType<typeof setTimeout>;
	let expanded = $state(false);

	// One line: a hint that does not fit scrolls through as a ticker, a short one stands still.
	let overflow = $state(0);
	function measure(el: HTMLElement) {
		const inner = el.firstElementChild as HTMLElement;
		const ro = new ResizeObserver(() => (overflow = Math.max(0, inner.scrollWidth - el.clientWidth)));
		ro.observe(el);
		ro.observe(inner);
		return () => ro.disconnect();
	}

	// When the active hint changes, show the old one briefly as "done" (✓) while the new one slides in.
	$effect(() => {
		const hint = s.active_hint ?? null;
		if ((hint?.key ?? null) !== (prev?.key ?? null) && prev) {
			completed = prev;
			clearTimeout(timer);
			timer = setTimeout(() => (completed = null), 1000);
		}
		if ((hint?.key ?? null) !== (prev?.key ?? null)) expanded = false;
		prev = hint;
	});
</script>

{#each s.active_encounter_notices ?? [] as notice, i (i)}
	<div class="encounter-notice-bar">
		<span class="encounter-notice-bar__icon" aria-hidden="true">⚠</span>
		<span class="encounter-notice-bar__text">{notice.text}</span>
	</div>
{/each}

{#snippet marquee(text: string)}
	<span
		class="hint-bar__marquee"
		class:hint-bar__marquee--run={overflow > 0 && !expanded}
		style="--hint-shift: -{overflow}px; --hint-time: {6 + overflow / 25}s">{text}</span
	>
{/snippet}

<div class="hint-bar-stack">
	{#if completed}
		<div class="hint-bar hint-bar--done">
			<span class="hint-bar__icon hint-bar__icon--done" aria-hidden="true">✓</span>
			<span class="hint-bar__text">{completed.text}</span>
		</div>
	{/if}
	{#if s.active_hint}
		{#key s.active_hint.key}
			<div class="hint-bar hint-bar--enter" class:hint-bar--open={expanded}>
				<span class="hint-bar__icon" aria-hidden="true" title={t('colony.hint_not_mandatory')}>!</span>
				{#if overflow > 0 || expanded}
					<!-- A cut-off hint opens first; its arrow then leads to the screen. -->
					<button
						class="hint-bar__text hint-bar__link hint-bar__toggle plain"
						type="button"
						aria-expanded={expanded}
						onclick={() => (expanded = !expanded)}
						{@attach measure}>{@render marquee(s.active_hint.text)}</button
					>
					{#if expanded}
						<a class="hint-bar__go" href={s.active_hint.target_url} aria-label={t('colony.hint_go')}>→</a>
					{/if}
				{:else}
					<a
						class="hint-bar__text hint-bar__link"
						href={s.active_hint.target_url}
						title={t('colony.hint_not_mandatory')}
						{@attach measure}>{@render marquee(s.active_hint.text)}</a
					>
				{/if}
			</div>
		{/key}
	{/if}
</div>
