<script lang="ts">
	// Reveals a text character by character behind a block cursor, like a terminal line.
	// For spoken lines and short system notes only (cantina dialogue, first-visit notes, discoveries), never for numbers or controls.
	// The whole text is in the DOM from the start (the rest is transparent): no layout jump, screen readers get it at once.
	import { mentions, type Part } from '#lib/i18n.ts';

	let {
		text,
		names = false,
		except
	}: {
		text: string;
		/** Mark the names of buildings, knowledge, ships and advisors: notes and descriptions, never spoken lines. */
		names?: boolean;
		except?: string;
	} = $props();
	const parts = $derived.by(() => {
		let start = 0;
		const all: Part[] = names ? mentions(text, except) : [{ text }];
		return all.map((p) => ({ ...p, start: (start += p.text.length) - p.text.length }));
	});
	let shown = $state(0);

	$effect(() => {
		const len = text.length;
		const step = Math.max(1, Math.ceil(len / 80)); // any length finishes within about 1.3 s
		shown = 0;
		const id = setInterval(() => {
			shown = Math.min(len, shown + step);
			if (shown >= len) clearInterval(id);
		}, 16);
		return () => clearInterval(id);
	});
</script>

{#snippet typed(part: string, start: number)}
	{@const at = shown - start}
	{part.slice(0, Math.max(0, at))}{#if at >= 0 && at < part.length}<span class="cursor" aria-hidden="true"></span>{/if}{#if at < part.length}<span class="rest">{part.slice(Math.max(0, at))}</span>{/if}
{/snippet}
{#each parts as p (p.start)}{#if p.kind}<span class="kind-name" class:rest={shown <= p.start} style:--kind="var(--kind-{p.kind})">{@render typed(p.text, p.start)}</span>{:else}{@render typed(p.text, p.start)}{/if}{/each}

<style>
	.rest {
		opacity: 0;
	}
	/* Zero-width anchor, so the cursor never pushes the text behind it. */
	.cursor {
		position: relative;
		display: inline-block;
		width: 0;
	}
	.cursor::after {
		content: '';
		position: absolute;
		left: 1px;
		bottom: -0.15em;
		width: 0.5em;
		height: 1.05em;
		background: var(--color-accent);
	}
</style>
