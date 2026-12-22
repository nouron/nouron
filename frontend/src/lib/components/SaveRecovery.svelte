<script lang="ts">
	// Shown instead of every screen while the stored save cannot be read.
	import Button from '#lib/components/Button.svelte';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import { api } from '#lib/stores/api.ts';
	import { downloadSave, loadSave } from '#lib/js/saveFile.ts';
	import { t } from '#lib/i18n.ts';

	let picker = $state<HTMLInputElement>();
	let failed = $state(false);
	let resetting = $state(false);

	async function choose(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (file) failed = !(await loadSave(file));
	}

	async function reset() {
		resetting = false;
		await api('/save', { method: 'DELETE' });
		window.location.assign('/lobby');
	}
</script>

<svelte:head><title>{t('settings.recovery_title')} – Nouron</title></svelte:head>

<main>
	<h1>{t('settings.recovery_title')}</h1>
	<p>{t('settings.recovery_text')}</p>
	{#if failed}<p class="failed" role="alert">{t('settings.save_load_failed')}</p>{/if}
	<div class="actions">
		<Button onclick={downloadSave}>{t('settings.save_download')}</Button>
		<Button variant="secondary" onclick={() => picker?.click()}>{t('settings.save_load')}</Button>
		<Button variant="secondary" onclick={() => (resetting = true)}>{t('settings.recovery_reset')}</Button>
		<input bind:this={picker} type="file" accept=".json,application/json" style="display: none" onchange={choose} />
	</div>
</main>

{#if resetting}
	<ConfirmDialog
		title={t('settings.recovery_reset')}
		message={t('settings.recovery_reset_confirm')}
		confirmLabel={t('settings.recovery_reset')}
		oncancel={() => (resetting = false)}
		onconfirm={reset}
	/>
{/if}

<style>
	main {
		max-width: 36rem;
		margin: 0 auto;
		padding: 12vh var(--space-md) var(--space-lg);
	}
	h1 {
		font-size: var(--text-h3-size, 1.25rem);
	}
	.failed {
		color: var(--color-danger);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
</style>
