<script module lang="ts">
	// One advisor card (front: portrait, type, name, rank; back: the data and the actions). The advisor screen shows them in
	// a carousel, the techtree opens one as a card; both get the same card and the same actions.
	export type Advisor = {
		id: number;
		rank: number;
		rank_name: string;
		ap_per_tick: number;
		active_ticks: number;
		progress_pct: number;
		next_rank_ticks: number | null;
		is_max_rank: boolean;
		is_unavailable: boolean;
		unavailable_until_tick: number | null;
		upkeep: number;
	};
	export type Slot = {
		position: number;
		key: string;
		name: string;
		desc: string;
		personell_id: number | null;
		hire_cost: number;
		junior_ap: number;
		junior_upkeep: number;
		cc_required: number;
		state: 'locked' | 'empty' | 'active' | 'unavailable';
		advisor: Advisor | null;
		is_path_open: boolean;
		preview_advisor_key: string | null;
		dismissed_this_tick?: boolean;
	};
	export type Result = {
		ok: boolean;
		message?: string;
		error?: string;
		slots?: Slot[];
		slotInfo?: unknown;
		apAvailable?: number;
		activeHint?: unknown;
	};
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import Res from '#lib/components/Res.svelte';
	import EntityChip from '#lib/components/EntityChip.svelte';
	import { api } from '#lib/stores/api.ts';
	import { shell } from '#lib/stores/shell.ts';
	import { t } from '#lib/i18n.ts';
	import '#lib/styles/advisors.css';
	import '#lib/styles/flipcard.css';

	let {
		slot,
		current = true,
		juniorUpkeep = 10,
		onapply
	}: { slot: Slot; current?: boolean; juniorUpkeep?: number; onapply: (res: Result) => void } = $props();

	const rankLabel = (rank: number) => t(`advisors.ui_rank_${rank}`);
	const ROLES = ['engineer', 'scientist', 'pilot', 'trader'];
	const PREREQ: Record<string, { slug: string; name: string }> = {
		scientist: { slug: 'sciencelab', name: t('techtree.building_sciencelab') },
		pilot: { slug: 'hangar', name: t('techtree.building_hangar') },
		trader: { slug: 'cantina', name: t('techtree.building_bar') }
	};
	const PORTRAITS: Record<string, string> = {
		engineer: 'construction_master_male',
		scientist: 'analyst_female',
		pilot: 'pilot_male',
		trader: 'trader_female'
	};

	const chipTip = (key: string) => ({ description: t(`advisors.${key}_desc`), meta: t('advisors.ap_label') });
	function portraitStyle(key: string) {
		const p = PORTRAITS[key];
		if (!p) return '';
		const url = `/img/advisors/${p}`;
		return `background-image: image-set(url('${url}.webp') 1x, url('${url}_lg.webp') 2x)`;
	}
	function effects(s: Slot) {
		const key = s.is_path_open
			? ({ path_open_2: 'scientist', path_open_3: 'pilot', path_open_4: 'trader' } as Record<string, string>)[s.key]
			: s.key;
		return key && ROLES.includes(key) ? t(`advisors.effects_${key}`) : s.is_path_open ? t('advisors.ui_path_pending') : '';
	}


	const role = $derived(slot.preview_advisor_key ?? slot.key);
	const typeName = $derived(ROLES.includes(role) ? t(`advisors.${role}`) : effects(slot));

	// Credits on hand (header data): a hire the colony cannot pay marks its cost chip.
	const credits = $derived($shell?.resource_bar_possessions?.[1]?.amount ?? Infinity);

	let dialog = $state<HTMLDialogElement>();
	let asking = $state(false);
	let errorMsg = $state<string | null>(null);
	let cardError = $state<string | null>(null);
	// Locks hire/fire/promote while a request runs: a double click must not act twice.
	let busy = $state(false);
	// Button answers first ("Eingestellt ✓"), then the card switches to its new state.
	let done = $state<{ label: string } | null>(null);
	// Card flip: the old face turns away edge-on, the new state is applied, the new face turns back in.
	let flip = $state<'out' | 'in' | null>(null);
	// Whether the card shows its back (the data); the front is the portrait.
	let back = $state(false);
	const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

	async function send(path: string, method: string, body?: object): Promise<Result> {
		busy = true;
		return api<Result>(path, { method, body, allowError: true })
			.catch(() => ({ ok: false, message: t('colony.network_error') }))
			.finally(() => (busy = false));
	}
	async function flipThen(change: () => void) {
		flip = 'out';
		await pause(180);
		change();
		back = false; // the new state is shown on the front
		await tick();
		flip = 'in';
		await pause(220);
		flip = null;
	}
	async function confirmThenApply(label: string, res: Result) {
		busy = true;
		done = { label: t(label) };
		await pause(1000);
		done = null;
		await flipThen(() => onapply(res));
		busy = false;
	}

	async function doHire() {
		const res = await send('/advisors/hire', 'POST', { personell_id: slot.personell_id });
		if (!res.ok) return void (cardError = res.message ?? t('advisors.ui_error_hire'));
		cardError = null;
		await confirmThenApply('advisors.ui_done_hired', res);
	}
	// Player-triggered promotion: no confirmation, fires directly like repair.
	async function doPromote() {
		if (!slot.advisor) return;
		const res = await send(`/advisors/${slot.advisor.id}/promote`, 'POST');
		if (!res.ok) return void (cardError = res.message ?? t('advisors.ui_error_promote'));
		cardError = null;
		await confirmThenApply('advisors.ui_done_promoted', res);
	}
	function openDialog() {
		asking = true;
		errorMsg = null;
		queueMicrotask(() => dialog?.showModal());
	}
	function closeDialog() {
		dialog?.close();
		asking = false;
		errorMsg = null;
	}
	async function doFire() {
		if (!slot.advisor) return;
		const res = await send(`/advisors/${slot.advisor.id}`, 'DELETE');
		if (!res.ok) return void (errorMsg = res.message ?? res.error ?? t('advisors.ui_error_fire'));
		closeDialog();
		busy = true;
		await flipThen(() => onapply(res));
		busy = false;
	}
</script>

{#snippet roleChip(key: string)}
	{#if ROLES.includes(key)}
		<EntityChip type="advisor" entityKey="advisor_{key}" label={t(`advisors.${key}`)} tooltip={chipTip(key)} />
	{/if}
{/snippet}

<div
	class="advisor-card"
	class:advisor-card--locked={slot.state === 'locked'}
	class:advisor-card--current={current}
	class:advisor-card--flip-out={flip === 'out'}
	class:advisor-card--flip-in={flip === 'in'}
>
	<div class="advisor-flip" class:advisor-flip--back={back} class:advisor-flip--instant={flip !== null}>
	<!-- Front: portrait, type, name and rank. Tap turns the card over to the data. -->
	<div
		class="advisor-face advisor-face--front"
		role="button"
		tabindex={back ? -1 : 0}
		aria-label={t('advisors.ui_flip_details', { name: typeName })}
		onclick={() => (back = true)}
		onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), (back = true))}
	>
		<div class="advisor-portrait" style={portraitStyle(role)}>
		{#if !PORTRAITS[role]}
			<svg
				class="advisor-portrait-placeholder"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<circle cx="12" cy="8" r="4" />
				<path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
			</svg>
		{/if}
	</div>

		<div class="card-caption">
			<h3 class="card-caption__title">{typeName}</h3>
			<p class="card-caption__sub">
				{slot.advisor
					? `${rankLabel(slot.advisor.rank)} · ${t('advisors.ui_card_name_pending')}`
					: slot.state === 'locked'
						? t('advisors.ui_locked_label')
						: t('advisors.ui_vacant')}
			</p>
		</div>
		<i class="bi bi-arrow-repeat advisor-face__hint" aria-hidden="true"></i>
	</div>

	<!-- Back: the data, with the portrait faintly behind. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the corner button turns it back by keyboard) -->
	<div
		class="advisor-face advisor-face--back"
		inert={!back}
		onclick={(e) => !(e.target as HTMLElement).closest('button, a') && (back = false)}
	>
		<div class="advisor-ghost" style={portraitStyle(role)}></div>
		<button class="advisor-flipback plain" type="button" aria-label={t('advisors.ui_flip_back')} onclick={() => (back = false)}>
			<i class="bi bi-arrow-repeat" aria-hidden="true"></i>
		</button>
	<div class="advisor-info">
		<h3 class="advisor-name" title={ROLES.includes(role) ? t(`advisors.${role}_desc`) : undefined}>
			{ROLES.includes(role) ? t(`advisors.${role}`) : effects(slot)}
		</h3>
		{#if slot.is_path_open && slot.state !== 'locked'}
			<p class="path-open-guidance">{t('advisors.ui_path_guidance')}</p>
		{:else if ROLES.includes(role)}
			{@const a = slot.advisor}
			<p class="advisor-person">{t('advisors.ui_card_name_pending')}</p>
			<dl class="advisor-facts">
				<div>
					<dt>{t('advisors.ui_card_requires')}</dt>
					<dd>{t('advisors.ui_card_requires_cc', { level: role === 'engineer' ? 1 : slot.cc_required })}</dd>
					{#if PREREQ[role]}<dd>{PREREQ[role].name}</dd>{/if}
				</div>
				<div>
					<dt>{t('advisors.ui_card_rank')}</dt>
					<dd>{a ? rankLabel(a.rank) : '–'}</dd>
					{#if a}<dd>{t('advisors.ui_ticks')}: {a.active_ticks}</dd>{/if}
					<dd>
						{t('advisors.ui_card_next_rank')}: {!a
							? rankLabel(1)
							: a.is_max_rank
								? t('advisors.ui_max')
								: `${rankLabel(a.rank + 1)} (${a.active_ticks}/${a.next_rank_ticks})`}
					</dd>
				</div>
				<div>
					<dt>{t('advisors.ui_card_unlocks')}</dt>
					<dd>+{a ? a.ap_per_tick : slot.junior_ap} AP</dd>
					<dd>{t(`advisors.unlock_${role}`)}</dd>
				</div>
				<div>
					<dt>{t('advisors.ui_card_costs')}</dt>
					{#if !a}<dd><Res res="Cr" amount={slot.hire_cost} /> {t('advisors.ui_card_once')}</dd>{/if}
					<dd><Res res="Cr" amount={a ? a.upkeep : juniorUpkeep} /> {t('advisors.ui_card_per_sol')}</dd>
				</div>
			</dl>
			{#if a?.is_unavailable}
				<p class="advisor-note">{t('advisors.ui_inactive_until', { tick: a.unavailable_until_tick ?? '' })}</p>
			{/if}
			{#if cardError}<p class="advisor-note" role="alert">{cardError}</p>{/if}
			<div class="advisor-actions">
				{#if slot.state === 'locked'}
					<p class="advisor-note advisor-note--locked">
						<i class="bi bi-lock" aria-hidden="true"></i>
						{PREREQ[role]
							? t('advisors.ui_locked_needs', { level: slot.cc_required, building: PREREQ[role].name })
							: t('advisors.ui_cc_required', { level: slot.cc_required })}
					</p>
				{:else}
					{#if done}
						<button class="btn-hire btn-hire--full btn-hire--done" disabled>
							<span>{done.label} <i class="bi bi-check-lg" aria-hidden="true"></i></span>
						</button>
					{:else if a}
						{#if !a.is_max_rank && a.next_rank_ticks !== null}
							<button
								class="btn-hire btn-hire--full"
								disabled={busy || a.active_ticks < a.next_rank_ticks}
								onclick={doPromote}>{t('advisors.ui_promote')}</button
							>
						{/if}
					{:else if slot.state === 'empty'}
						<button
							class="btn-hire btn-hire--full"
							disabled={busy || credits < slot.hire_cost || slot.dismissed_this_tick}
							onclick={doHire}
						>
							<span>{t('advisors.dialog_hire')}</span>
							<Res res="Cr" amount={slot.hire_cost} class={credits < slot.hire_cost ? 'hire-cost--short' : ''} />
						</button>
						{#if slot.dismissed_this_tick}<p class="advisor-note">{t('advisors.error_dismissed_this_tick')}</p>{/if}
					{/if}
					{#if a}
						<div class="advisor-drawer">
							<div><button class="btn-fire btn-fire--full" onclick={openDialog}>{t('advisors.dialog_fire')}</button></div>
						</div>
					{/if}
				{/if}
			</div>
		{/if}
	</div>
	</div>
	</div>
</div>


<dialog class="advisor-dialog" bind:this={dialog} onclose={() => (asking = false)}>
{#if asking}
		<h3>{t('advisors.dialog_fire_title')}</h3>
		<p class="dialog-cost"><strong>{@render roleChip(slot.key)}</strong> {t('advisors.dialog_fire_confirm')}</p>
		<div class="dialog-error">{errorMsg ?? ''}</div>
		<div class="dialog-actions">
			<button class="btn-cancel" onclick={closeDialog}>{t('advisors.dialog_cancel')}</button>
			<button class="btn-confirm-fire" disabled={busy} onclick={doFire}>{t('advisors.dialog_fire')}</button>
		</div>
	{/if}
</dialog>

<style>
	:global(.hire-cost--short) {
		background: var(--color-danger-bg) !important;
		border-color: var(--color-danger) !important;
		color: var(--color-danger-fg) !important;
	}
</style>
