<script lang="ts">
	// Running text: resource amounts ("30 Cr", "-12 RG", "4 KOL") get their icon, names of buildings, knowledge, ships and
	// advisors the narrow bar of their kind.
	import Res from './Res.svelte';
	import { mentions } from '#lib/i18n.ts';

	const KEY: Record<string, string> = { CR: 'Cr', RG: 'Rg', CO: 'Co', OR: 'Or', KOL: 'Sup' };
	// Amount (optionally signed, "a / b" ranges, "/Sol" rates) followed by a resource abbreviation.
	const AMOUNT = /([+\-−]?\d[\d.,]*(?:\s?\/\s?\d[\d.,]*)?)\s?(Cr|CR|Rg|RG|Co|CO|Or|OR|KOL)\b/g;

	let { text, except }: { text: string; /** Title of the card it stands on: not marked. */ except?: string } = $props();
	const parts = $derived(text.split(AMOUNT));
</script>

{#each parts as part, i (i)}{#if i % 3 === 1}<Res plain res={KEY[parts[i + 1].toUpperCase()]} amount={part} />{:else if i % 3 === 0}{#each mentions(part, except) as m, n (n)}{#if m.kind}<span class="kind-name" style:--kind="var(--kind-{m.kind})">{m.text}</span>{:else}{m.text}{/if}{/each}{/if}{/each}
