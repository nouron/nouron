<script lang="ts">
	// Header: logo, AP ring, trust, end-Sol button; below it the hint bar and the materials row.
	// Navigation, including the user menu, lives in BottomNav.
	import { page } from '$app/state';
	import { backCloses } from '#lib/backCloses.svelte.ts';
	import type { Shell } from '#lib/stores/shell.ts';
	import HintBar from './HintBar.svelte';
	import ResourceBar, { canHover } from './ResourceBar.svelte';
	import SolButton from './SolButton.svelte';

	let { s, onhint }: { s: Shell; onhint: () => void } = $props();

	// Open header popup (trust / AP / a material); one at a time.
	let open = $state<string | null>(null);
	// With a mouse the popups come and go by hovering: nothing for the back button.
	backCloses(() => open !== null && !canHover(), () => (open = null));
	$effect(() => {
		void page.url.pathname;
		open = null;
	});
</script>

<svelte:window
	onclick={(e) => {
		if (!(e.target as Element).closest('.rc')) open = null;
	}}
	onkeydown={(e) => {
		if (e.key === 'Escape') open = null;
	}}
/>

<header class="app-header">
	<div class="topbar">
		<a href="/" class="logo">Nouron</a>

		<div class="right">
			<ResourceBar {s} keys={['ap', 'trust']} top bind:open />
			{#if s.in_active_run}
				<SolButton ready={s.colony_ap === 0} sol={s.current_sol} />
			{/if}
		</div>
	</div>

	<HintBar {s} onopen={onhint} />

	{#if s.in_active_run}
		<div class="materials"><ResourceBar {s} bind:open /></div>
	{/if}
</header>

<style>
	.app-header {
		position: sticky;
		top: 0;
		/* Above the bottom chrome (200) and page panels, so header popups are never covered; MobileSheet (300) stays on top. */
		z-index: 250;
		background: var(--face-bar);
		border-bottom: 1px solid var(--color-border-strong);
		box-shadow: 0 4px 12px rgba(22, 25, 30, 0.12);
	}
	.topbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-md);
		height: 60px;
		padding: 0 var(--space-md);
	}
	.logo {
		font-family: var(--font-display);
		text-transform: uppercase;
		font-weight: 700;
		letter-spacing: var(--text-logo-tracking);
		font-size: 1.35rem;
		color: var(--color-text-primary);
		text-decoration: none;
		flex-shrink: 0;
	}
	.logo:hover {
		color: var(--color-accent);
	}
	.right {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		position: relative;
	}
	.materials {
		border-top: 1px solid var(--color-navbar-border);
		background: linear-gradient(180deg, #dde2e7 0%, #eceff2 100%);
		box-shadow: inset 0 2px 4px rgba(22, 25, 30, 0.12);
	}
	/* A visible hint already draws the line between itself and the materials. */
	.app-header :global(.hint-bar-stack:not(:empty) + .materials) {
		border-top: 0;
	}
	@media (max-width: 599px) {
		.topbar {
			gap: var(--space-xs);
			padding: 0 var(--space-sm);
		}
	}
	@media (max-width: 359px) {
		.logo {
			font-size: 1.05rem;
			letter-spacing: 0.16em;
		}
	}
</style>
