<script lang="ts">
	// Header: logo, trust, AP ring, end-Sol button; below it the materials row and the hint bar.
	// Navigation, including the user menu, lives in BottomNav.
	import type { Shell } from '#lib/stores/shell.ts';
	import HintBar from './HintBar.svelte';
	import ResourceBar from './ResourceBar.svelte';
	import SolButton from './SolButton.svelte';

	let { s }: { s: Shell } = $props();

	// Open header popup (trust / AP / a material); one at a time.
	let open = $state<string | null>(null);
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
			<ResourceBar {s} keys={['trust', 'ap']} top bind:open />
			{#if s.in_active_run}
				<SolButton ready={s.colony_ap === 0} sol={s.current_sol} />
			{/if}
		</div>
	</div>

	{#if s.in_active_run}
		<div class="materials"><ResourceBar {s} bind:open /></div>
	{/if}

	<HintBar {s} />
</header>

<style>
	.app-header {
		position: sticky;
		top: 0;
		z-index: 100;
		background: var(--color-navbar-bg);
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
		letter-spacing: var(--text-h1-tracking);
		font-size: 0.9rem;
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
		border-bottom: 1px solid var(--color-navbar-border);
	}
	@media (max-width: 599px) {
		.topbar {
			gap: var(--space-xs);
			padding: 0 var(--space-sm);
		}
	}
	@media (max-width: 359px) {
		.logo {
			font-size: 0.72rem;
			letter-spacing: 0.16em;
		}
	}
</style>
