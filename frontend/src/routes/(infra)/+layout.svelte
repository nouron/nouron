<script lang="ts">
	// Frame of the screens outside a running run (lobby, result, codex).
	import '#lib/styles/resources.css';
	import '#lib/styles/infra.css';
	import { page } from '$app/state';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import { refreshShell, shell } from '#lib/stores/shell.ts';

	let { children } = $props();
	let bottomH = $state(0);

	$effect(() => {
		refreshShell().catch(() => {});
	});
</script>

{#if $shell}
	<header class="infra-header">
		<nav><a href="/lobby" class="infra-brand">Nouron</a></nav>
	</header>
{/if}

{#key page.url.pathname}
	<!-- A card sheet of the page ends above the navigation. -->
	<main class="infra-main" style:--app-bottom-h="{bottomH}px">
		{@render children()}
	</main>
{/key}

{#if $shell}
	<div class="bottom-chrome" bind:offsetHeight={bottomH}>
		<BottomNav s={$shell} infra />
	</div>
{/if}

<style>
	nav {
		display: flex;
		align-items: center;
		height: 56px;
	}
	.bottom-chrome {
		position: fixed;
		bottom: 0;
		left: var(--page-gutter);
		right: var(--page-gutter);
		z-index: 200;
	}
	main {
		padding-bottom: 96px !important;
	}
</style>
