<script lang="ts">
	import Res from '#lib/components/Res.svelte';
	// Port of resources/views/advisors/index.blade.php + public/js/advisors.js (ADR 0006 stage 4a).
	import '#lib/styles/advisors.css';
	import { onMount } from 'svelte';
	import { api, ApiError, BACKEND_URL } from '#lib/stores/auth.ts';
	import { refreshShell, setAp, setHint, shell, type Shell } from '#lib/stores/shell.ts';
	import { t } from '#lib/i18n.ts';
	import { Carousel } from '#lib/carousel.svelte.ts';
	import EntityChip from '#lib/components/EntityChip.svelte';

	const rankLabel = (rank: number) => t(`advisors.ui_rank_${rank}`);

	type Advisor = {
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
	type Slot = {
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
	};
	type SlotInfo = { used: number; max: number; cc_level: number };
	type Result = { ok: boolean; message?: string; error?: string; slots?: Slot[]; slotInfo?: SlotInfo; apAvailable?: number; activeHint?: unknown };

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

	let slots = $state<Slot[]>([]);
	let juniorUpkeep = $state(10);
	let loadError = $state('');
	let dialogSlot = $state<Slot | null>(null);
	// Hire error shown on the card it belongs to (hiring fires directly, like building; only firing asks first).
	let cardError = $state<{ key: string; msg: string } | null>(null);
	let errorMsg = $state<string | null>(null);
	let pageError = $state<string | null>(null);
	let dialog = $state<HTMLDialogElement>();
	const carousel = new Carousel(4);

	// Credits on hand (header data): a hire the colony cannot pay marks its cost chip.
	const credits = $derived($shell?.resource_bar_possessions?.[1]?.amount ?? Infinity);
	const roleOf = (s: Slot) => s.preview_advisor_key ?? s.key;
	const chipTip = (key: string) => ({ description: t(`advisors.${key}_desc`), meta: t('advisors.ap_label') });
	function portraitStyle(key: string) {
		const p = PORTRAITS[key];
		if (!p) return '';
		const url = `${BACKEND_URL}/img/advisors/${p}`;
		return `background-image: image-set(url('${url}.webp') 1x, url('${url}_lg.webp') 2x)`;
	}
	function effects(s: Slot) {
		const key = s.is_path_open
			? ({ path_open_2: 'scientist', path_open_3: 'pilot', path_open_4: 'trader' } as Record<string, string>)[s.key]
			: s.key;
		return key && ROLES.includes(key) ? t(`advisors.effects_${key}`) : s.is_path_open ? t('advisors.ui_path_pending') : '';
	}

	function openDialog(slot: Slot) {
		dialogSlot = slot;
		errorMsg = null;
		queueMicrotask(() => dialog?.showModal());
	}
	function closeDialog() {
		dialog?.close();
		dialogSlot = null;
		errorMsg = null;
	}

	/** Apply a successful action: new slots, header resync (credits, AP, hint). */
	function apply(res: Result) {
		if (res.slots) slots = res.slots;
		if (res.apAvailable !== undefined) setAp(res.apAvailable);
		if ('activeHint' in res) setHint(res.activeHint as Shell['active_hint']);
		refreshShell();
	}

	// Locks hire/fire/promote while a request runs: a double click must not act twice.
	let busy = $state(false);
	async function send(path: string, method: string, body?: object): Promise<Result> {
		busy = true;
		return api<Result>(path, { method, body, allowError: true })
			.catch(() => ({ ok: false, message: t('colony.network_error') }))
			.finally(() => (busy = false));
	}

	// Button answers first ("Eingestellt ✓"), then the card switches to its new state.
	let done = $state<{ key: string; label: string } | null>(null);
	async function confirmThenApply(slot: Slot, label: string, res: Result) {
		busy = true;
		done = { key: slot.key, label: t(label) };
		await new Promise((r) => setTimeout(r, 1000));
		done = null;
		busy = false;
		apply(res);
	}

	async function doHire(slot: Slot) {
		const res = await send('/advisors/hire', 'POST', { personell_id: slot.personell_id });
		if (!res.ok) return void (cardError = { key: slot.key, msg: res.message ?? t('advisors.ui_error_hire') });
		cardError = null;
		await confirmThenApply(slot, 'advisors.ui_done_hired', res);
	}

	// Blade left the AP/credits chips stale after firing; the shell refresh covers it here.
	async function doFire() {
		if (!dialogSlot?.advisor) return;
		const res = await send(`/advisors/${dialogSlot.advisor.id}`, 'DELETE');
		if (!res.ok) return void (errorMsg = res.message ?? res.error ?? t('advisors.ui_error_fire'));
		apply(res);
		closeDialog();
	}

	// Player-triggered promotion: no confirmation, fires directly like repair.
	async function doPromote(slot: Slot) {
		if (!slot.advisor) return;
		const res = await send(`/advisors/${slot.advisor.id}/promote`, 'POST');
		if (!res.ok) return void (pageError = res.message ?? t('advisors.ui_error_promote'));
		pageError = null;
		await confirmThenApply(slot, 'advisors.ui_done_promoted', res);
	}

	onMount(() => {
		api<{ slots: Slot[]; slotInfo: SlotInfo; junior_upkeep: number }>('/advisors')
			.then((d) => {
				slots = d.slots;
				juniorUpkeep = d.junior_upkeep;
				carousel.count = d.slots.length;
			})
			.catch((e) => {
				if (!(e instanceof ApiError && e.status === 401)) loadError = String(e.message ?? e);
			});
	});
</script>

{#snippet roleChip(key: string)}
	{#if ROLES.includes(key)}
		<EntityChip type="advisor" entityKey="advisor_{key}" label={t(`advisors.${key}`)} tooltip={chipTip(key)} />
	{/if}
{/snippet}

{#if loadError}<p class="error load-error" role="alert">{loadError}</p>{/if}

<div class="advisors-page" {@attach carousel.attach}>
	<h1 class="sr-only">{t('advisors.ui_title')}</h1>

	{#if pageError}<p class="dialog-error" role="alert">{pageError}</p>{/if}

	<div class="carousel-wrapper">
		<button class="carousel-arrow" onclick={carousel.prev} disabled={carousel.index === 0} aria-label={t('advisors.ui_prev')}
			>&#8249;</button
		>

		<!-- svelte-ignore a11y_no_static_element_interactions (swipe is a touch shortcut; arrows and dots stay usable) -->
		<div
			class="carousel-viewport"
			ontouchstart={carousel.touchstart}
			ontouchmove={carousel.touchmove}
			ontouchend={carousel.touchend}
		>
			<div class="carousel-track" style={carousel.trackStyle}>
				{#each slots as slot, i (slot.key)}
					{@const role = roleOf(slot)}
					<div
						class="advisor-card"
						class:advisor-card--locked={slot.state === 'locked'}
						class:advisor-card--current={i === carousel.index}
					>
						<!-- Section 2: portrait -->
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
								{#if cardError?.key === slot.key}<p class="advisor-note" role="alert">{cardError.msg}</p>{/if}
								<div class="advisor-actions">
									{#if slot.state === 'locked'}
										<p class="advisor-note advisor-note--locked">
											<i class="bi bi-lock" aria-hidden="true"></i>
											{PREREQ[role]
												? t('advisors.ui_locked_needs', { level: slot.cc_required, building: PREREQ[role].name })
												: t('advisors.ui_cc_required', { level: slot.cc_required })}
										</p>
									{:else}
										{#if done?.key === slot.key}
											<button class="btn-hire btn-hire--full btn-hire--done" disabled>
												<span>{done.label} <i class="bi bi-check-lg" aria-hidden="true"></i></span>
											</button>
										{:else if a}
											{#if !a.is_max_rank && a.next_rank_ticks !== null}
												<button
													class="btn-hire btn-hire--full"
													disabled={busy || a.active_ticks < a.next_rank_ticks}
													onclick={() => doPromote(slot)}>{t('advisors.ui_promote')}</button
												>
											{/if}
										{:else if slot.state === 'empty'}
											<button class="btn-hire btn-hire--full" disabled={busy || credits < slot.hire_cost} onclick={() => doHire(slot)}>
												<span>{t('advisors.dialog_hire')}</span>
												<Res res="Cr" amount={slot.hire_cost} class={credits < slot.hire_cost ? 'hire-cost--short' : ''} />
											</button>
										{/if}
										{#if a}
											<div class="advisor-drawer">
												<div><button class="btn-fire btn-fire--full" onclick={() => openDialog(slot)}>{t('advisors.dialog_fire')}</button></div>
											</div>
										{/if}
									{/if}
								</div>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</div>

		<button
			class="carousel-arrow"
			onclick={carousel.next}
			disabled={carousel.index >= slots.length - 1}
			aria-label={t('advisors.ui_next')}>&#8250;</button
		>
	</div>

	<!-- Pagination dots (mobile only, hidden on desktop via CSS) -->
	<div class="carousel-dots">
		{#each slots as slot, i (slot.key)}
			<button
				class="carousel-dot"
				class:carousel-dot--active={i === carousel.index}
				onclick={() => carousel.goTo(i)}
				aria-label={slot.name}
			></button>
		{/each}
	</div>

	<dialog class="advisor-dialog" bind:this={dialog} onclose={() => (dialogSlot = null)}>
		{#if dialogSlot}
			<h3>{t('advisors.dialog_fire_title')}</h3>
			<p class="dialog-cost"><strong>{@render roleChip(dialogSlot.key)}</strong> {t('advisors.dialog_fire_confirm')}</p>
			<div class="dialog-error">{errorMsg ?? ''}</div>
			<div class="dialog-actions">
				<button class="btn-cancel" onclick={closeDialog}>{t('advisors.dialog_cancel')}</button>
				<button class="btn-confirm-fire" disabled={busy} onclick={doFire}>{t('advisors.dialog_fire')}</button>
			</div>
		{/if}
	</dialog>
</div>

<style>
	.load-error {
		padding: var(--space-md);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	:global(.hire-cost--short) {
		background: var(--color-danger-bg) !important;
		border-color: var(--color-danger) !important;
		color: var(--color-danger-fg) !important;
	}
</style>
