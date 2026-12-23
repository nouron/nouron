<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	import '#lib/styles/hints.css';
	import { t } from '#lib/i18n.ts';
	import type { Shell } from '#lib/stores/shell.ts';

	let { s }: { s: Shell } = $props();

	type Hint = NonNullable<Shell['active_hint']>;
	let completed = $state<Hint | null>(null);
	let prev: Hint | null = null;
	let timer: ReturnType<typeof setTimeout>;
	let expanded = $state(false);

	// One line: a hint that does not fit runs through as an endless ticker (right to left, a separator between
	// the repeats); a short one stands still. `loop` is the width of one text plus separator.
	let overflow = $state(0);
	let loop = $state(0);
	const running = $derived(overflow > 0 && !expanded);
	function measure(el: HTMLElement) {
		const ro = new ResizeObserver(() => {
			const copy = el.querySelector<HTMLElement>('.hint-bar__copy');
			const txt = el.querySelector<HTMLElement>('.hint-bar__txt');
			if (!copy || !txt) return;
			overflow = Math.max(0, txt.offsetWidth - el.clientWidth);
			loop = copy.offsetWidth;
		});
		ro.observe(el);
		const copy = el.querySelector('.hint-bar__copy');
		if (copy) ro.observe(copy);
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
		<span class="encounter-notice-bar__text"><ResText text={notice.text} /></span>
	</div>
{/each}

{#snippet marquee(text: string)}
	<span
		class="hint-bar__marquee"
		class:hint-bar__marquee--run={running}
		style="--hint-loop: -{loop}px; --hint-time: {Math.max(4, loop / 35)}s"
		><span class="hint-bar__copy"><span class="hint-bar__txt"><ResText text={text} /></span></span>{#if running}<span
				class="hint-bar__copy"
				aria-hidden="true"><span class="hint-bar__txt"><ResText text={text} /></span></span
			>{/if}</span
	>
{/snippet}

<div class="hint-bar-stack">
	{#if completed}
		<div class="hint-bar hint-bar--done">
			<span class="hint-bar__icon hint-bar__icon--done" aria-hidden="true">✓</span>
			<span class="hint-bar__text"><ResText text={completed.text} /></span>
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
