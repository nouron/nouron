<script lang="ts">
	import '../app.css';
	import { watchBack } from '#lib/backCloses.svelte.ts';
	import Toast from '#lib/components/Toast.svelte';
	import SaveRecovery from '#lib/components/SaveRecovery.svelte';
	import { saveUnreadable } from '#lib/stores/api.ts';
	import type { LayoutProps } from './$types';

	// Resource icons are served by the backend (public/img/icons, ADR 0001); CSS reads them via these properties.
	const ICONS = { cr: 'credits', sup: 'colonists', rg: 'regolith', co: 'compounds', or: 'organics', tr: 'trust' };
	const iconVars = Object.entries(ICONS)
		.map(([k, f]) => `--icon-${k}: url(/img/icons/res_${f}.webp);`)
		.join(' ') + ` --map-ground: url(/img/tiles/ground_background.webp);`;

	let { children }: LayoutProps = $props();
	watchBack();
</script>

<svelte:head>
	<link rel="icon" href="/favicon.ico" />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- static, built from constants -->
	{@html `<style>:root { ${iconVars} }</style>`}
</svelte:head>

{#if $saveUnreadable}
	<SaveRecovery />
{:else}
	{@render children()}
{/if}
<Toast />
