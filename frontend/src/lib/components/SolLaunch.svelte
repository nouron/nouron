<script lang="ts">
	// "SOL N starts": number, word and button come in one after the other. Used by the Sol report and the run intro,
	// both inside a dark overlay dialog.
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { t } from '#lib/i18n.ts';

	let { sol, label, titleId, onbegin }: { sol: number; label: string; titleId: string; onbegin: () => void } = $props();

	let phase = $state(0); // 0 nothing, 1 Sol number, 2 "starts", 3 button
	let button = $state<HTMLButtonElement>();

	onMount(() => {
		if (prefersReducedMotion.current) return void (phase = 3);
		const timers = [150, 900, 2000].map((ms, i) => setTimeout(() => (phase = i + 1), ms));
		return () => timers.forEach(clearTimeout);
	});
	$effect(() => {
		if (phase === 3) button?.focus();
	});
</script>

<div class="sol-launch">
	<div class="sol-launch__text" id={titleId}>
		<div class="sol-launch__sol" class:shown={phase >= 1}>SOL {sol}</div>
		<div class="sol-launch__starts" class:shown={phase >= 2}>{t('colony.sol_report_screen3_starts')}</div>
	</div>
	<button bind:this={button} type="button" class="sol-launch__begin" class:shown={phase >= 3} disabled={phase < 3} onclick={onbegin}
		>{label}</button
	>
</div>

<style>
	.sol-launch {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3rem;
		min-height: 60vh;
		text-align: center;
	}
	.sol-launch__text {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		font-family: var(--font-title);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.sol-launch__sol,
	.sol-launch__starts {
		opacity: 0;
		translate: 0 1.5rem;
		transition:
			opacity 0.7s ease,
			translate 0.7s ease;
	}
	.sol-launch__sol {
		font-size: clamp(2.5rem, 8vw, 5rem);
		line-height: 1;
		color: #fff;
	}
	.sol-launch__starts {
		font-size: clamp(1.1rem, 3vw, 1.6rem);
		color: rgba(255, 255, 255, 0.65);
	}
	/* The one button without the glossy face: a thin outline, so nothing competes with the Sol number. */
	.sol-launch__begin {
		min-height: 44px;
		padding: 0.45rem 1.1rem;
		border: 1px solid rgba(255, 255, 255, 0.4);
		border-radius: 0 var(--bevel-md) 0 var(--bevel-md);
		background: transparent;
		color: rgba(255, 255, 255, 0.85);
		font: 600 0.875rem/1.2 var(--font-body);
		letter-spacing: 0.08em;
		cursor: pointer;
		opacity: 0;
		transition:
			opacity 0.5s ease,
			border-color 0.15s,
			color 0.15s;
	}
	.sol-launch .shown {
		opacity: 1;
		translate: none;
	}
	.sol-launch__begin:hover {
		border-color: rgba(255, 255, 255, 0.7);
		color: #fff;
	}
	.sol-launch__begin:focus-visible {
		outline: 2px solid #fff;
		outline-offset: 3px;
	}
</style>
