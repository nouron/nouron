<script lang="ts">
	// Bottom navigation: two bars (colony / account), desktop and mobile alike. The route picks the bar, the rightmost
	// tile swaps them by sliding. Groups with a sub-navigation open a tile row directly above the bar.
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { t } from '#lib/i18n.ts';
	import { LOCAL, logout } from '#lib/stores/auth.ts';
	import type { Shell } from '#lib/stores/shell.ts';

	let { s, infra = false, onfeedback }: { s: Shell; infra?: boolean; onfeedback?: () => void } = $props();

	type Item = { key: string; icon: string; label: string; href: string; locked?: string; badge?: number; action?: () => void };
	type Group = Item & { children?: Item[] };

	// Lobby, codex, settings: everything that is about the player, not the running colony.
	const menu = $derived<Item[]>([
		{ key: 'runs', icon: 'bi-list-check', label: t('lobby.nav_runs'), href: '/lobby' },
		{ key: 'codex', icon: 'bi-journal-bookmark', label: t('colony.nav_codex'), href: '/codex' },
		{ key: 'settings', icon: 'bi-gear', label: t('colony.user_nav_settings'), href: '/settings' },
		...(s.is_admin ? [{ key: 'admin', icon: 'bi-shield', label: t('feedback.admin_title'), href: '/admin/feedback' }] : []),
		// Offline there is no server to send feedback to and no account to leave.
		...(!LOCAL && onfeedback
			? [{ key: 'feedback', icon: 'bi-chat-left-text', label: t('feedback.button'), href: '', action: onfeedback }]
			: []),
		...(!LOCAL ? [{ key: 'logout', icon: 'bi-power', label: t('colony.user_nav_logout'), href: '', action: logout }] : [])
	]);

	// Offline and for non-admins the account bar fits as it is; server-only entries share one tile to keep it at five.
	const account = $derived.by<Group[]>(() => {
		const main = menu.slice(0, 3);
		const more = menu.slice(3);
		return more.length
			? [...main, { key: 'more', icon: 'bi-three-dots', label: t('colony.nav_menu'), href: '', children: more }]
			: main;
	});

	const colony = $derived<Group[]>([
		{
			key: 'colony',
			icon: 'bi-hexagon',
			label: t('colony.nav_group_colony'),
			href: '',
			badge: s.unread_nexus_count,
			children: [
				{ key: 'cc', icon: 'bi-diagram-2', label: t('command_center.nav_label').replace('zentrale', '\u00ADzentrale'), href: '/command-center' },
				{ key: 'map', icon: 'bi-map', label: t('colony.nav_map'), href: '/colony' },
				{ key: 'advisors', icon: 'bi-people', label: t('colony.nav_advisors'), href: '/advisors' },
				{ key: 'log', icon: 'bi-journal-text', label: t('colony.nav_log'), href: '/comm-log', badge: s.unread_nexus_count },
				{ key: 'nexusdb', icon: 'bi-database', label: t('colony.nav_nexusdb'), href: '/nexus-db' }
			]
		},
		{ key: 'techtree', icon: 'bi-diagram-3', label: t('colony.nav_techtree'), href: '/techtree' },
		{
			key: 'cantina',
			icon: 'bi-cup-hot',
			label: t('colony.nav_cantina'),
			href: '/cantina',
			locked: s.bar_built ? undefined : t('colony.nav_cantina_locked')
		},
		{
			key: 'hangar',
			icon: 'bi-rocket',
			label: t('colony.nav_hangar'),
			href: '/hangar',
			locked: s.hangar_built ? undefined : t('colony.nav_hangar_locked')
		}
	]);

	// Manual swap; the next route change falls back to the bar of that screen.
	let override = $state<'colony' | 'account' | null>(null);
	const bar = $derived(override ?? (infra ? 'account' : 'colony'));
	const groups = $derived(bar === 'account' ? account : colony);
	// Both bars sit side by side in one sliding track.
	const panes = $derived([
		{ name: 'colony', groups: colony },
		{ name: 'account', groups: account }
	]);
	// Without a running run there is no colony to switch to.
	const canSwap = $derived(!infra || s.in_active_run);

	let openKey = $state<string | null>(null);
	let root = $state<HTMLElement>();

	const here = (href: string) => href !== '' && page.url.pathname.startsWith(href);
	const groupActive = (g: Group) => here(g.href) || !!g.children?.some((c) => here(c.href));

	async function toggle(g: Group) {
		if (openKey === g.key) {
			openKey = null;
			return;
		}
		openKey = g.key;
		await tick();
		root?.querySelector<HTMLElement>(`#subnav-${g.key} a, #subnav-${g.key} button`)?.focus();
	}

	function swap() {
		override = bar === 'colony' ? 'account' : 'colony';
		// Coming from an account screen, open the colony group right away: the map stays two taps away.
		openKey = infra && override === 'colony' ? 'colony' : null;
	}

	function close(returnFocus: boolean) {
		const key = openKey;
		openKey = null;
		if (returnFocus && key) root?.querySelector<HTMLElement>(`[data-trigger="${key}"]`)?.focus();
	}

	// After every route change: close the sub-navigation and show the screen's own bar again.
	$effect(() => {
		void page.url.pathname;
		openKey = null;
		override = null;
	});
</script>

<svelte:window
	onclick={(e) => {
		if (openKey && root && !root.contains(e.target as Node)) close(false);
	}}
	onkeydown={(e) => {
		if (e.key === 'Escape' && openKey) {
			e.preventDefault();
			close(true);
		}
	}}
/>

{#snippet tile(item: Item, active: boolean)}
	{#if item.action}
		<button type="button" class="tile" onclick={item.action}>
			<i class="bi {item.icon}" aria-hidden="true"></i><span class="label">{item.label}</span>
		</button>
	{:else if item.locked}
		<button
			type="button"
			class="tile locked"
			aria-disabled="true"
			aria-describedby="why-{item.key}"
			title={item.locked}
		>
			<i class="bi {item.icon}" aria-hidden="true"></i><span class="label">{item.label}</span>
		</button>
		<span id="why-{item.key}" class="sr-only">{item.locked}</span>
	{:else}
		<a href={item.href} class="tile" class:active aria-current={active ? 'page' : undefined}>
			<i class="bi {item.icon}" aria-hidden="true"></i><span class="label">{item.label}</span>
			{#if item.badge}<span class="badge">{item.badge}</span>{/if}
		</a>
	{/if}
{/snippet}

<nav class="bottom-nav" aria-label={t('colony.nav_main_aria')} bind:this={root}>
	<div class="viewport">
		<div class="track" class:track--account={bar === 'account'}>
			{#each panes as pane (pane.name)}
				<div class="pane" inert={pane.name !== bar}>
					{#each pane.groups as g (g.key)}
						{@const active = groupActive(g)}
						<div class="slot">
							{#if g.children}
								<button
									type="button"
									class="tile"
									class:active
									data-trigger={g.key}
									aria-current={active ? 'true' : undefined}
									aria-expanded={openKey === g.key}
									aria-controls="subnav-{g.key}"
									onclick={() => toggle(g)}
								>
									<i class="bi {g.icon}" aria-hidden="true"></i><span class="label"
										>{g.label}<i class="bi bi-caret-up-fill caret" class:flipped={openKey === g.key} aria-hidden="true"
										></i></span
									>
									{#if g.badge}<span class="badge">{g.badge}</span>{/if}
								</button>
							{:else}
								{@render tile(g, here(g.href))}
							{/if}
						</div>
					{/each}
				</div>
			{/each}
		</div>
	</div>
	{#if canSwap}
		<div class="slot slot--swap">
			<button
				type="button"
				class="tile swap"
				data-bar={bar}
				aria-label={bar === 'colony' ? t('colony.nav_menu') : t('colony.nav_group_colony')}
				onclick={swap}
			>
				<i class="bi bi-arrow-left-right" aria-hidden="true"></i>
			</button>
		</div>
	{/if}
	<!-- Outside the sliding track, which would clip it. -->
	{#each groups as g (g.key)}
		{#if g.children && openKey === g.key}
			<ul class="subnav" id="subnav-{g.key}" aria-label={g.label}>
				{#each g.children as c (c.key)}
					<li>{@render tile(c, here(c.href))}</li>
				{/each}
			</ul>
		{/if}
	{/each}
</nav>

<style>
	.bottom-nav {
		position: relative;
		display: flex;
		justify-content: center;
		min-height: 64px;
		padding: 4px var(--space-sm) calc(4px + env(safe-area-inset-bottom));
		background: var(--color-navbar-bg);
		border-top: 1px solid var(--color-navbar-border);
		box-shadow: 0 -1px 3px rgba(0, 0, 0, 0.04);
	}
	/* 4px headroom: the active tile's accent line sits above the tile. */
	/* Five equal fields on both levels: four in the sliding pane, the fifth for the swap tile. */
	.viewport {
		flex: 0 1 36rem;
		min-width: 0;
		overflow: hidden;
		margin-top: -4px;
		padding-top: 4px;
	}
	.track {
		display: flex;
		height: 100%;
		transition: translate 0.3s var(--ease-out);
	}
	.track--account {
		translate: -100% 0;
	}
	.pane {
		flex: 0 0 100%;
		min-width: 0;
		display: flex;
		justify-content: center;
	}
	.slot {
		flex: 0 0 25%;
		min-width: 0;
		display: flex;
	}
	.tile {
		position: relative;
		flex: 1;
		min-width: 44px;
		min-height: 56px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		padding: 2px 4px;
		font: inherit;
		font-size: 0.72rem;
		line-height: 1.2;
		color: #4a4a58;
		white-space: nowrap;
		text-decoration: none;
		background: none;
		border: none;
		border-radius: 6px;
		cursor: pointer;
	}
	.tile .bi:first-child {
		font-size: 1.25rem;
		transition: translate 0.18s var(--ease-out);
	}
	.tile:hover:not(.locked) .bi:first-child {
		translate: 0 -2px;
	}
	.tile:active:not(.locked) .bi:first-child {
		translate: 0 1px;
	}
	/* Accent line on the top edge: draws in when the tile becomes the active one. */
	.tile::before {
		content: '';
		position: absolute;
		top: -4px;
		left: 18%;
		right: 18%;
		height: 2px;
		background: var(--color-accent);
		transform: scaleX(0);
		transition: transform 0.3s var(--ease-out);
	}
	.tile.active::before {
		transform: scaleX(1);
	}
	.tile:hover {
		color: var(--color-text-primary);
	}
	.tile.active {
		color: var(--color-accent);
		font-weight: 600;
	}
	.tile.locked {
		opacity: 0.45;
		cursor: not-allowed;
	}
	.tile.locked:hover {
		color: #4a4a58;
	}
	.label {
		display: inline-flex;
		align-items: center;
		height: 1.2em;
	}
	.caret {
		line-height: 1;
		margin-left: 0.25em;
		font-size: 0.45em;
		opacity: 0.4;
		transition: transform var(--duration-fast);
	}
	.caret.flipped {
		transform: rotate(180deg);
	}
	/* The swap tile is not a destination: set apart by a divider. */
	.slot--swap {
		flex: 0 1 9rem;
		border-left: 1px solid var(--color-navbar-border);
	}
	@media (max-width: 480px) {
		.bottom-nav {
			padding-left: 2px;
			padding-right: 2px;
		}
		.tile {
			min-width: 0;
			padding: 2px 0;
			font-size: 0.66rem;
		}
		.caret {
			margin-left: 0.1em;
		}
	}
	@media (max-width: 359px) {
		.tile {
			font-size: 0.58rem;
		}
	}
	.badge {
		position: absolute;
		top: 2px;
		right: calc(50% - 1.6em);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 1.1rem;
		height: 1.1rem;
		padding: 0 0.25em;
		border-radius: var(--radius-round);
		corner-shape: round;
		background: var(--color-danger);
		color: #fff;
		font-size: 0.65rem;
		font-weight: 700;
		line-height: 1;
	}
	.subnav {
		position: absolute;
		bottom: 100%;
		left: 0;
		right: 0;
		display: flex;
		justify-content: center;
		margin: 0;
		padding: 2px;
		list-style: none;
		background: var(--color-navbar-bg);
		border-top: 1px solid var(--color-navbar-border);
		box-shadow: var(--shadow-flyout);
		animation: subnav-up 0.2s var(--ease-out);
	}
	/* Comes out from behind the main nav: the clip keeps the part still below its top edge hidden. */
	@keyframes subnav-up {
		from {
			translate: 0 100%;
			clip-path: inset(-20px 0 100% 0);
		}
		to {
			translate: 0 0;
			clip-path: inset(-20px 0 0 0);
		}
	}
	.subnav li {
		flex: 0 1 9rem;
		width: 20%;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	/* Lower than the main bar; a long label may take a second line. */
	.subnav .tile {
		min-height: 44px;
		gap: 0;
		white-space: normal;
		text-align: center;
	}
	.subnav .tile .bi:first-child {
		font-size: 1.05rem;
	}
	.subnav .label {
		height: auto;
		line-height: 1.1;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
