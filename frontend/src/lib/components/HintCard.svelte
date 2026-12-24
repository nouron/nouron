<script lang="ts">
	// The whole text of the running hint as a card, opened by a tap on the hint bar. Rendered after the page's own
	// content (game layout), so it lies over an open detail card.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { t } from '#lib/i18n.ts';
	import type { Shell } from '#lib/stores/shell.ts';
	import MobileSheet from './MobileSheet.svelte';
	import ResText from './ResText.svelte';

	let { hint, open = $bindable() }: { hint: Shell['active_hint']; open: boolean } = $props();

	const elsewhere = $derived(!!hint && new URL(hint.target_url, page.url.href).href !== page.url.href);

	// Gone with its page and with its hint.
	$effect(() => {
		void hint?.key;
		return () => (open = false);
	});
</script>

<MobileSheet open={open && !!hint} title={t('colony.hint_title')} onclose={() => (open = false)} card fit bottom>
	{#if hint}
		<div class="hint-card">
			<p><ResText text={hint.text} /></p>
			<div class="card-actions">
				<div class="dialog-actions">
					<button type="button" onclick={() => (open = false)}>{t('colony.sheet_close')}</button>
					{#if elsewhere}
						<button type="button" class="dialog-primary" onclick={() => goto(hint.target_url)}>{t('colony.hint_go')}</button>
					{/if}
				</div>
			</div>
		</div>
	{/if}
</MobileSheet>

<style>
	.hint-card {
		padding: 0 1rem;
	}
	p {
		margin: 0;
		line-height: 1.5;
	}
	.dialog-actions {
		margin-top: 0;
	}
</style>
