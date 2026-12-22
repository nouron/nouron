<script lang="ts">
	// One page.
	import { onMount } from 'svelte';
	import Button from '#lib/components/Button.svelte';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import { api } from '#lib/stores/api.ts';
	import { locale as currentLocale, t, useLocale } from '#lib/i18n.ts';

	type Data = {
		username: string;
		display_name: string;
		onboarding_hints: boolean;
		locale: string;
		supported_locales: string[];
	};
	type Result = { ok?: boolean; message?: string; errors?: Record<string, string[]> };

	let d = $state<Data | null>(null);
	let alert = $state<{ type: 'success' | 'error'; text: string } | null>(null);
	let errors = $state<Record<string, string[]>>({});
	let busy = $state(false);

	onMount(async () => {
		d = await api<Data>('/settings');
	});

	async function save(path: string, body: object, e?: Event): Promise<boolean> {
		e?.preventDefault();
		busy = true;
		errors = {};
		try {
			const res = await api<Result>(`/settings/${path}`, { method: 'PATCH', body, allowError: true });
			if (res.ok) alert = { type: 'success', text: res.message ?? '' };
			else errors = res.errors ?? {};
			if (!res.ok && !res.errors) alert = { type: 'error', text: res.message ?? '' };
			return !!res.ok;
		} catch {
			alert = { type: 'error', text: t('colony.network_error') };
			return false;
		} finally {
			busy = false;
		}
	}

	async function download() {
		const { save } = await api<{ save: string }>('/save');
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([save], { type: 'application/json' }));
		link.download = `nouron-${new Date().toISOString().slice(0, 10)}.json`;
		link.click();
		URL.revokeObjectURL(link.href);
	}

	let picker = $state<HTMLInputElement>();
	let chosen = $state<File | null>(null);

	function choose(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		chosen = input.files?.[0] ?? null;
		input.value = ''; // the same file again must ask again
	}

	async function load() {
		const file = chosen!;
		chosen = null;
		const res = await api<Result>('/save', { method: 'PUT', body: { save: await file.text() }, allowError: true });
		// A full reload: language, texts and the frame around the screens come from the loaded game.
		if (res.ok) window.location.assign('/lobby');
		else alert = { type: 'error', text: res.message ?? '' };
	}
</script>

<svelte:head><title>{t('settings.title')} – Nouron</title></svelte:head>

{#if alert}<p class="infra-alert infra-alert--{alert.type}" role="alert">{alert.text}</p>{/if}

{#snippet error(name: string)}
	{#if errors[name]}<small class="field-error">{errors[name][0]}</small>{/if}
{/snippet}

{#if d}
	<div class="settings">
		<h1 class="sr-only">{d.username}</h1>
		<section>
			<h2><i class="bi bi-person"></i> {t('settings.display_name_title')}</h2>
			<form onsubmit={(e) => save('name', { display_name: d!.display_name }, e)}>
				<label
					>{t('settings.profile_display_name')}
					<input bind:value={d.display_name} maxlength="50" required aria-invalid={!!errors.display_name} />
					{@render error('display_name')}
				</label>
				<Button type="submit" disabled={busy}>{t('settings.save')}</Button>
			</form>
		</section>

		<section>
			<h2><i class="bi bi-info-circle"></i> {t('settings.onboarding_title')}</h2>
			<!-- Saves on toggle: one switch needs no extra button. -->
			<label class="switch">
				<input
					type="checkbox"
					role="switch"
					bind:checked={d.onboarding_hints}
					disabled={busy}
					onchange={() => save('onboarding', { onboarding_hints: d!.onboarding_hints })}
				/>
				{t('settings.onboarding_label')}
			</label>
			<p class="help">{t('settings.onboarding_help')}</p>
			<!-- No cards while the switch is off, so there is nothing to bring back then. -->
			<Button variant="secondary" disabled={busy || !d.onboarding_hints} onclick={() => save('info-cards', {})}>{t('settings.info_cards_restore')}</Button>
		</section>

		<section>
			<h2><i class="bi bi-translate"></i> {t('settings.language')}</h2>
			<form onsubmit={(e) => save('locale', { locale: d!.locale }, e).then((ok) => ok && useLocale(d!.locale))}>
				<label>
					<select bind:value={d.locale} aria-label={t('settings.language')} aria-invalid={!!errors.locale}>
						{#each d.supported_locales as code (code)}<option value={code}>{t(`settings.locale_${code}`)}</option>{/each}
					</select>
					{@render error('locale')}
				</label>
				<Button type="submit" disabled={busy || d.locale === currentLocale}>{t('settings.save')}</Button>
			</form>
		</section>

		<section>
			<h2><i class="bi bi-floppy"></i> {t('settings.save_title')}</h2>
			<p class="help">{t('settings.save_help')}</p>
			<div class="save-actions">
				<Button onclick={download}>{t('settings.save_download')}</Button>
				<Button variant="secondary" onclick={() => picker?.click()}>{t('settings.save_load')}</Button>
				<input bind:this={picker} type="file" accept=".json,application/json" hidden onchange={choose} />
			</div>
		</section>
	</div>
{/if}

{#if chosen}
	<ConfirmDialog
		title={t('settings.save_load')}
		message={t('settings.save_load_confirm')}
		confirmLabel={t('settings.save_load')}
		oncancel={() => (chosen = null)}
		onconfirm={load}
	/>
{/if}

<style>
	.settings {
		max-width: 36rem;
	}
	h1 {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
	}
	section {
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		padding: var(--space-md);
		margin-bottom: var(--space-md);
		background: var(--color-surface);
	}
	h2 {
		font-size: var(--text-h4-size, 1rem);
		margin: 0 0 var(--space-sm);
	}
	@media (max-width: 599px) {
		h2 {
			letter-spacing: 0.08em;
		}
	}
	select {
		display: block;
		width: 100%;
		margin-top: var(--space-xs);
		padding: 0.5rem;
		font: inherit;
	}
	.switch {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
	}
	.help {
		font-size: 0.85rem;
		color: var(--color-text-secondary);
		margin: var(--space-sm) 0;
	}
	.save-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
	.field-error {
		color: var(--color-danger);
		font-size: 0.85rem;
	}
</style>
