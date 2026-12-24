<script lang="ts">
	// Opening of a new run: a science fiction quote for a few seconds (a tap or key goes on), then "Sol 1 starts".
	import '#lib/styles/sol.css';
	import { dialogOut } from '#lib/cardMotion.ts';
	import { quotes, t } from '#lib/i18n.ts';
	import { runIntro } from '#lib/stores/shell.ts';
	import SolLaunch from '#lib/components/SolLaunch.svelte';

	let { sol }: { sol: number } = $props();

	const list = quotes();
	const quote = list[Math.floor(Math.random() * list.length)];
	let launching = $state(!quote);

	const close = () => runIntro.set(false);

	$effect(() => {
		// Reading time: a moment to arrive plus the length of the text.
		const timer = setTimeout(() => (launching = true), 3000 + (quote?.text.length ?? 0) * 45);
		return () => clearTimeout(timer);
	});
	$effect(() => close); // left by the back button: do not open again later
</script>

<svelte:window
	onkeydown={(e) => {
		if (launching || !['Enter', ' '].includes(e.key)) return;
		e.preventDefault();
		launching = true;
	}}
/>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Enter, space and Escape do the same) -->
<dialog
	class="sol-overlay sol-overlay--report run-intro"
	class:run-intro--quote={!launching}
	aria-labelledby="run-intro-title"
	{@attach (d: HTMLDialogElement) => d.showModal()}
	onclick={() => (launching = true)}
	oncancel={(e) => {
		if (launching) return;
		e.preventDefault(); // first Escape only skips the quote
		launching = true;
	}}
	onclose={close}
	out:dialogOut
>
	{#if launching}
		<SolLaunch {sol} label={t('colony.run_intro_begin')} titleId="run-intro-title" onbegin={close} />
	{:else}
		<figure id="run-intro-title">
			<blockquote>{quote.text}</blockquote>
			<figcaption>{quote.source}</figcaption>
		</figure>
	{/if}
</dialog>

<style>
	.run-intro {
		transition: background-color 0.8s ease;
	}
	.run-intro--quote {
		background-color: rgb(22, 25, 30);
		cursor: pointer;
	}
	figure {
		max-width: 34rem;
		margin: 0;
		padding: 2rem;
		text-align: center;
		color: #fff;
		animation: quote-in 1.2s ease backwards 0.3s;
	}
	blockquote {
		margin: 0;
		font: 400 clamp(1.15rem, 4vw, 1.6rem) / 1.6 var(--font-title);
		text-wrap: balance;
	}
	figcaption {
		margin-top: 1.5rem;
		font-size: 0.85rem;
		color: rgba(255, 255, 255, 0.65);
		animation: quote-in 1.2s ease backwards 1.3s;
	}
	@keyframes quote-in {
		from {
			opacity: 0;
		}
	}
</style>
