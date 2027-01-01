<script lang="ts">
	import '#lib/styles/hangar.css';
	import { onMount } from 'svelte';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { refreshShell, setAp } from '#lib/stores/shell.ts';
	import { t } from '#lib/i18n.ts';
	import { showToast } from '#lib/stores/toast.ts';
	import { Carousel } from '#lib/carousel.svelte.ts';
	import { bayLabel, fail, freeBays, post, shipLabel, type Family, type HangarData, type Result } from '#lib/hangar.ts';
	import ApUpgradeButton from '#lib/components/ApUpgradeButton.svelte';
	import EntityInfo from '#lib/components/EntityInfo.svelte';
	import HangarDialogs from '#lib/components/HangarDialogs.svelte';
	import InfoCard from '#lib/components/InfoCard.svelte';
	import ResText from '#lib/components/ResText.svelte';
	import ShipCard from '#lib/components/ShipCard.svelte';

	let d = $state<HangarData | null>(null);
	let loadError = $state('');
	let dialogs = $state<HangarDialogs>();
	let trainingLoading = $state<Record<string, boolean>>({});
	let pendingAssign = $state<Record<number, string>>({});
	let pendingLoading = $state<Record<number, boolean>>({});
	const carousel = new Carousel(0);
	const training = new Carousel(0);

	// Two tabs: dispatching is the main activity, training is the rarer one (owner 2026-11-16).
	let tab = $state<'bays' | 'training'>('bays');
	// Trainings that can take an AP right now (shown as a count on the tab).
	const trainingOpen = $derived(
		(d?.trainingFamilies ?? []).filter((f) => !f.locked_until && f.ap_for_levelup > 0 && !(f.ap_cap && f.ap_cap.remaining <= 0)).length
	);
	const freeSlots = $derived(d ? freeBays(d) : []);
	/** Resync the header after AP / Organika / Credits changed. */
	function sync(res: Result) {
		if (res.apAvailable !== undefined) setAp(res.apAvailable as number);
		refreshShell();
	}

	/** An action went through: header and hangar show the new state. */
	function apply(res: Result) {
		sync(res);
		return load();
	}

	async function load() {
		const r = await api<HangarData>('/hangar');
		d = r;
		showInfo = r.firstVisit && !infoDismissed;
		carousel.count = r.slots.length + (showInfo ? 1 : 0);
		training.count = r.trainingFamilies.length;
	}
	// The first-visit explanation is the first card of the carousel until it is confirmed.
	let showInfo = $state(false);
	let infoDismissed = false;
	const off = $derived(showInfo ? 1 : 0);
	function dismissInfo() {
		infoDismissed = true;
		showInfo = false;
		carousel.count -= 1;
	}

	async function assignShip(id: number) {
		const bay = parseInt(pendingAssign[id] ?? '', 10);
		if (!bay || !d) return;
		pendingLoading[id] = true;
		const res = await post('/colony/hangar/assign', { ship_row_id: id, bay });
		pendingLoading[id] = false;
		if (!res.ok) return void showToast(fail(res));
		await apply(res);
	}

	// ── Training (path depth of mission families, T41) ──────────────────────

	async function investTraining(fam: Family) {
		if (trainingLoading[fam.key] || !d) return;
		trainingLoading[fam.key] = true;
		const res = await post(`/colony/path-depth/mission_family/${fam.key}/invest`, { ap: 1 });
		trainingLoading[fam.key] = false;
		if (!res.ok) return void showToast((res.message || res.error || '') as string);
		sync(res);
		// Mission rewards are priced with the family level on the server: refetch so shown = paid.
		if (res.leveled_up) return load();
		Object.assign(fam, {
			level: res.level,
			ap_spend: res.ap_spend,
			ap_for_levelup: res.ap_for_levelup,
			level_cap: res.level_cap,
			ap_cap: res.ap_cap ?? null
		});
		const required = d.trainingBuildingGate[fam.level + 1];
		fam.lock_reason =
			required !== undefined && fam.level >= fam.level_cap
				? t('pathdepth.ui_locked_building', { building: t('buildings.hangar'), level: required })
				: null;
	}

	onMount(() => {
		load().catch((e) => {
			if (!(e instanceof ApiError && e.status === 401)) loadError = String(e.message ?? e);
		});
	});
</script>

{#if loadError}<p class="error load-error" role="alert">{loadError}</p>{/if}

{#if d}
	{@const data = d}
	<div class="hangar-page">
		<h1 class="sr-only">{t('colony.hangar_title')}</h1>

		{#if data.slots.length === 0}
			<p class="hangar-none"><ResText text={t('colony.hangar_none_built')} /></p>
		{:else}
			{#if data.broken}<p class="hangar-none"><ResText text={t('colony.hangar_broken')} /></p>{/if}
			<div class="tab-bar" role="tablist">
				<button type="button" role="tab" class="plain-tab" class:plain-tab--active={tab === 'bays'} aria-selected={tab === 'bays'} onclick={() => (tab = 'bays')}
					>{t('colony.hangar_tab_bays')}</button
				>
				<button type="button" role="tab" class="plain-tab" class:plain-tab--active={tab === 'training'} aria-selected={tab === 'training'} onclick={() => (tab = 'training')}
					>{t('pathdepth.ui_training_title')}
					{#if trainingOpen && !data.broken}<span class="tab-count">{t('colony.hangar_tab_open', { n: trainingOpen })}</span>{/if}</button
				>
			</div>

			{#if tab === 'training'}
			<!-- Training: path depth of mission families (T41), one card per family, everything on the front. -->
			<div class="carousel-wrapper" {@attach training.attach}>
				<button class="carousel-arrow" onclick={training.prev} disabled={training.index === 0} aria-label={t('pathdepth.ui_training_prev')}
					>&#8249;</button
				>
				<!-- svelte-ignore a11y_no_static_element_interactions (swipe is a touch shortcut; arrows and dots stay usable) -->
				<div class="carousel-viewport" ontouchstart={training.touchstart} ontouchmove={training.touchmove} ontouchend={training.touchend}>
					<div class="carousel-track" style={training.trackStyle}>
						{#each data.trainingFamilies as fam, i (fam.key)}
							<article
								class="hangar-card hangar-training-card"
								class:hangar-card--current={i === training.index}
								class:hangar-training-card--locked={fam.locked_until}
							>
								<img class="hangar-training-img" src="/img/training/{fam.key}.webp" alt="" />
								<div class="hangar-training-body">
									<h3 class="card-caption__title">{fam.name}</h3>
									<EntityInfo
										level={fam.level}
										maxLevel={data.trainingMaxLevel}
										gains={{ ...fam.gains, unlocks_now: fam.missions }}
										words={{ opened: t('pathdepth.ui_training_for') }}
									/>
									<div class="hangar-training-action">
										{#if fam.locked_until}
											<p class="hangar-training-lock"><i class="bi bi-lock-fill" aria-hidden="true"></i> <ResText text={fam.lock_reason ?? ''} /></p>
										{:else if fam.ap_for_levelup <= 0}
											<p class="hangar-training-progress">{t('pathdepth.ui_level_max')}</p>
										{:else}
											<div class="hangar-training-buy">
												<ApUpgradeButton
													row={fam}
													label={t('pathdepth.ui_train')}
													blocked={data.broken || !!trainingLoading[fam.key]}
													gateReason={fam.lock_reason}
													tipId="training-tip-{fam.key}"
													capTip={t('pathdepth.ui_training_ap_cap_tooltip')}
													onclick={() => investTraining(fam)}
												/>
												{#if fam.lock_reason}<p class="hangar-training-lock"><i class="bi bi-lock-fill" aria-hidden="true"></i> <ResText text={fam.lock_reason ?? ''} /></p>{/if}
												<p class="hangar-training-progress">
													{t('pathdepth.ui_invest_progress', { spent: fam.ap_spend, needed: fam.ap_for_levelup })}{#if fam.ap_cap}{' · '}<span
															title={t('pathdepth.ui_training_ap_today', { spent: fam.ap_cap.spent, cap: fam.ap_cap.cap })}
															>{t('pathdepth.ui_training_ap_today_short', { spent: fam.ap_cap.spent, cap: fam.ap_cap.cap })}</span
														>{/if}
												</p>
											</div>
										{/if}
									</div>
								</div>
							</article>
						{/each}
					</div>
				</div>
				<button
					class="carousel-arrow"
					onclick={training.next}
					disabled={training.index >= training.count - 1}
					aria-label={t('pathdepth.ui_training_next')}>&#8250;</button
				>
			</div>
			<div class="carousel-dots">
				{#each data.trainingFamilies as fam, i (fam.key)}
					<button class="carousel-dot" class:carousel-dot--active={i === training.index} onclick={() => training.goTo(i)} aria-label={fam.name}></button>
				{/each}
			</div>
			{:else}
				<!-- Ships delivered while no bay was free: they wait here for a few Sols, then they are gone. Rare (off-the-books deliveries). -->
				{#each data.pendingShips as ship (ship.id)}
					{@const expires = ship.expires_at_tick || ship.pending_until_tick}
					<div class="hangar-pending-notice">
						<span class="hangar-pending-name"
							><i class="bi bi-hourglass-split" aria-hidden="true"></i>
							{t('colony.hangar_pending_waiting', { ship: shipLabel(ship.name) })}{#if expires}{' · '}{t('colony.hangar_pending_expires', { tick: expires + 1 })}{/if}</span
						>
						<!-- No free bay: nothing to choose, the line alone says what is going on. -->
						{#if freeSlots.length}
						<select class="hangar-pending-select" bind:value={pendingAssign[ship.id]}>
							<option value="">{t('colony.hangar_assign_select')}</option>
							{#each freeSlots as free (free.bay)}
								<option value={String(free.bay)}>{t('colony.hangar_bay', { n: free.bay })}</option>
							{/each}
						</select>
						<button class="btn-hangar-action btn-hangar-action--inline" onclick={() => assignShip(ship.id)} disabled={data.broken || !pendingAssign[ship.id] || pendingLoading[ship.id]}>
							{pendingLoading[ship.id] ? '…' : t('colony.hangar_assign_hangar')}
						</button>
						{/if}
					</div>
				{/each}


			<div class="carousel-wrapper" {@attach carousel.attach}>
				<button class="carousel-arrow" onclick={carousel.prev} disabled={carousel.index === 0} aria-label={t('colony.hangar_prev_bay')}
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
						{#if showInfo}
							<InfoCard screen="hangar" class="hangar-card {carousel.index === 0 ? 'hangar-card--current' : ''}" ondismiss={dismissInfo} />
						{/if}
						{#each data.slots as slot, i (slot.bay)}
							{@const ship = slot.ship}
							<div class="hangar-card" class:hangar-card--current={i + off === carousel.index}>
							<div class="hangar-bay">
							<span class="hangar-bay-label">{bayLabel(slot.bay)}</span>
							{#if ship}
							<div class="hangar-docked">
								<ShipCard {ship} bay={slot.bay} {data} onmissions={(bay) => dialogs?.openMissions(bay)} onapply={apply} />
							</div>
							{:else}
								<div class="hangar-bay-empty">
										<span class="hangar-subtitle">{t(!slot.open ? 'colony.hangar_empty' : slot.bay === 0 ? 'colony.hangar_empty_apron' : 'colony.hangar_empty_bay')}</span>
										{#if !slot.open}
												<p class="hangar-training-lock"><i class="bi bi-lock-fill" aria-hidden="true"></i> {t('colony.hangar_bay_locked', { level: slot.required_level ?? '' })}</p>
											{:else if slot.bay !== 0}
											<div style="display:contents">
												<div class="hangar-nexus-request-wrap">
													<button class="btn-hangar-nexus-request" onclick={() => dialogs?.openRequest(slot.bay)} disabled={data.broken}>
														<svg
															viewBox="0 0 20 20"
															fill="none"
															stroke="currentColor"
															stroke-width="1.5"
															stroke-linecap="round"
															stroke-linejoin="round"
															aria-hidden="true"
															class="hangar-nexus-icon"
														>
															<circle cx="10" cy="10" r="8" />
															<path d="M10 6v4l3 3" />
														</svg>
														<span>{t('colony.hangar_nexus_request')}</span>
													</button>
												</div>
											</div>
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
					disabled={carousel.index >= carousel.count - 1}
					aria-label={t('colony.hangar_next_bay')}>&#8250;</button
				>
			</div>

			<div class="carousel-dots">
				{#if showInfo}
					<button class="carousel-dot" class:carousel-dot--active={carousel.index === 0} onclick={() => carousel.goTo(0)} aria-label={t('colony.first_visit_hangar_title')}></button>
				{/if}
				{#each data.slots as slot, i (slot.bay)}
					<button
						class="carousel-dot"
						class:carousel-dot--active={i + off === carousel.index}
						onclick={() => carousel.goTo(i + off)}
						aria-label={bayLabel(slot.bay)}
					></button>
				{/each}
			</div>

			{/if}
		{/if}

		<HangarDialogs bind:this={dialogs} {data} onapply={apply} />
	</div>

{/if}

<style>
	.load-error {
		padding: var(--space-md);
	}
	.hangar-none {
		color: var(--color-text-secondary);
		margin: var(--space-md);
		padding: var(--space-md);
		background: #fff;
		border: 1px solid var(--color-border-strong);
		border-radius: 6px;
		text-align: center;
	}
</style>
