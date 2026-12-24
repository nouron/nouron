<script lang="ts">
	// Frame of every in-run screen: header (with the materials row), page, bottom navigation page transition.
	import '#lib/styles/resources.css';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import HintCard from '#lib/components/HintCard.svelte';
	import RunIntro from '#lib/components/RunIntro.svelte';
	import { refreshShell, runIntro, shell, solEpoch } from '#lib/stores/shell.ts';

	let { children } = $props();
	let hintOpen = $state(false);

	$effect(() => {
		refreshShell().catch(() => {});
	});

	// Like the run.started middleware: without a started run the in-run screens send you to the lobby.
	$effect(() => {
		if ($shell && !$shell.in_active_run) goto('/lobby', { replaceState: true });
	});

	// Publish the measured chrome heights as --app-header-h / --app-bottom-h on :root (the one place for layout heights).
	// The chrome appears once the shell is loaded, so a MutationObserver re-syncs the observed elements.
	$effect(() => {
		const root = document.documentElement;
		const apply = () => {
			const h = document.querySelector<HTMLElement>('.app-header');
			const d = document.querySelector<HTMLElement>('.bottom-chrome');
			root.style.setProperty('--app-header-h', `${h ? h.offsetHeight : 0}px`);
			root.style.setProperty('--app-bottom-h', `${d ? d.offsetHeight : 0}px`);
		};
		const ro = new ResizeObserver(apply);
		const sync = () => {
			ro.disconnect();
			document.querySelectorAll('.app-header, .bottom-chrome').forEach((el) => ro.observe(el));
			apply();
		};
		const mo = new MutationObserver(sync);
		mo.observe(document.body, { childList: true, subtree: true });
		sync();
		return () => {
			mo.disconnect();
			ro.disconnect();
			root.style.removeProperty('--app-header-h');
			root.style.removeProperty('--app-bottom-h');
		};
	});
</script>

{#if $shell}
	<AppHeader s={$shell} onhint={() => (hintOpen = true)} />
{/if}

{#if $runIntro && $shell?.current_sol}
	<RunIntro sol={$shell.current_sol} />
{/if}

{#key page.url.pathname + page.url.search + ':' + $solEpoch}
	<main>
		{@render children()}
		<HintCard hint={$shell?.active_hint ?? null} bind:open={hintOpen} />
	</main>
{/key}

{#if $shell}
	<div class="bottom-chrome">
		<BottomNav s={$shell} />
	</div>
{/if}

<style>
	.bottom-chrome {
		position: fixed;
		bottom: 0;
		left: var(--page-gutter);
		right: var(--page-gutter);
		z-index: 200;
	}
	/* Reserve the measured height of the fixed bottom chrome so content never hides behind it. */
	main {
		padding-bottom: var(--app-bottom-h);
	}
</style>
