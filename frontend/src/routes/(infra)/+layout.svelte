<script lang="ts">
	// Frame of the screens outside a running run (lobby, result, codex) — port of layouts/infra.blade.php.
	import '#lib/styles/resources.css';
	import '#lib/styles/infra.css';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import DebugBar from '#lib/components/DebugBar.svelte';
	import FeedbackButton from '#lib/components/FeedbackButton.svelte';
	import ComingSoon from '#lib/components/ComingSoon.svelte';
	import { LOCAL, token } from '#lib/stores/auth.ts';
	import { refreshShell, shell } from '#lib/stores/shell.ts';

	let { children } = $props();
	let feedback = $state<FeedbackButton>();

	$effect(() => {
		if (!$token) goto('/login');
	});
	$effect(() => {
		if ($token) refreshShell().catch(() => {});
	});
</script>

{#if $shell}
	<header class="infra-header">
		<nav><a href="/lobby" class="infra-brand">Nouron</a></nav>
	</header>
{/if}

{#key page.url.pathname}
	<main class="infra-main">
		{#if LOCAL && !/^\/(lobby$|settings$|codex$|run\/)/.test(page.url.pathname)}<ComingSoon />{:else}{@render children()}{/if}
	</main>
{/key}

{#if $shell}
	{#if !LOCAL}<FeedbackButton bind:this={feedback} floating={false} />{/if}
	<div class="bottom-chrome">
		<BottomNav s={$shell} infra onfeedback={() => feedback?.open()} />
		{#if $shell.is_admin}<DebugBar docked />{/if}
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
		left: 0;
		right: 0;
		z-index: 200;
	}
	main {
		padding-bottom: 96px !important;
	}
</style>
