<script lang="ts">
	// What the player learned about each figure.
	import '#lib/styles/nexusdb.css';
	import { onMount } from 'svelte';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { characterRole, t } from '#lib/i18n.ts';

	type Character = { slug: string; name: string | null; role: string | null; unlocked: number[]; max_entries: number };
	let characters = $state<Character[]>([]);
	let loadError = $state('');

	onMount(() => {
		api<{ characters: Character[] }>('/codex')
			.then((d) => (characters = d.characters))
			.catch((e) => {
				if (!(e instanceof ApiError && e.status === 401)) loadError = String(e.message ?? e);
			});
	});
</script>

{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}

<div class="codex">
	<h1 class="sr-only">{t('colony.codex_heading')}</h1>
	<p class="muted">{t('colony.codex_page_intro')}</p>

	{#each characters as c (c.slug)}
		<details class="nexusdb-item">
			<summary class="nexusdb-item-title">
				<span class="who">{c.name ?? t('colony.codex_locked_entry')}{#if c.role}<small class="muted">{characterRole(c.slug, c.role)}</small>{/if}</span>
				<span class="count">{c.unlocked.length} / {c.max_entries}</span>
			</summary>
			<div class="nexusdb-item-body">
			{#if c.unlocked.length === 0}
				<p class="muted">{t('colony.codex_no_entries_yet')}</p>
			{:else}
				<ul>
					{#each Array.from({ length: c.max_entries }, (_, i) => i + 1) as n (n)}
						{@const open = c.unlocked.includes(n)}
						<li class:muted={!open}>{open ? t(`colony.codex_entry_${c.slug}_${n}`) : t('colony.codex_locked_entry')}</li>
					{/each}
				</ul>
			{/if}
			</div>
		</details>
	{/each}
</div>

<style>
	.codex {
		max-width: 48rem;
	}
	.muted {
		color: var(--color-text-secondary);
	}
	details {
		margin-bottom: var(--space-sm);
	}
	.who {
		flex: 1;
	}
	small {
		display: block;
		font: 400 0.8rem/1.3 var(--font-body);
		letter-spacing: 0;
		text-transform: none;
	}
	.count {
		font: 700 0.85rem var(--font-mono);
		letter-spacing: 0;
		color: var(--color-text-secondary);
	}
	.nexusdb-item-body > :is(ul, p) {
		margin: 0;
	}
</style>
