<script lang="ts">
	// The two dialogs of a hangar, one instance per page: order a ship from Nexus, send a docked one on a mission.
	import '#lib/styles/hangar.css';
	import '#lib/styles/dialogs.css';
	import Res from '#lib/components/Res.svelte';
	import ResText from '#lib/components/ResText.svelte';
	import { REQUIRED_LEVEL, SHIP_KEY, fail, post, shipLabel, type HangarData, type Mission, type Result, type Target } from '#lib/hangar.ts';
	import { shell } from '#lib/stores/shell.ts';
	import { showToast } from '#lib/stores/toast.ts';
	import { locale, t } from '#lib/i18n.ts';

	let { data, onapply }: { data: HangarData; /** An action went through: load the new state. */ onapply: (res: Result) => unknown } = $props();

	let missionDialog = $state<HTMLDialogElement>();
	let requestDialog = $state<HTMLDialogElement>();
	let mm = $state({
		bay: 0,
		shipKey: null as string | null,
		/** Picked target per mission, as index into its list. */
		targets: {} as Record<string, string>,
		loading: false
	});
	let rm = $state({ bay: 0, only: 0, useNexusCredit: false, consulAp: 0, loading: false });

	/** `only`: offer just this ship type. */
	export function openRequest(bay: number, only = 0) {
		rm = { bay, only, useNexusCredit: false, consulAp: 0, loading: false };
		requestDialog?.showModal();
	}

	export function openMissions(bay: number) {
		const ship = data.slots.find((s) => s.bay === bay)?.ship;
		mm = { bay, shipKey: ship ? (SHIP_KEY[ship.ship_id] ?? null) : null, targets: {}, loading: false };
		// A crate of compounds or else the richest find is preselected, so a salvage flight takes one click too.
		for (const m of missions) {
			if (m.target_type !== 'find_tile' || !m.targets?.length) continue;
			const loads = m.targets.map((tg) => (tg.carry?.[mm.shipKey ?? ''] ?? 0) + (tg.res === 'CO' ? 1000 : 0));
			mm.targets[m.key] = String(loads.indexOf(Math.max(...loads)));
		}
		missionDialog?.showModal();
	}

	// ── Nexus request ───────────────────────────────────────────────────────

	const consulApSliderMax = $derived(
		Math.min(
			data.verfuegbareVerhandlungsAP ?? 0,
			Math.max(0, ...Object.values(data.shipCosts ?? {}).map((e) => e.max_consul_ap ?? 0))
		)
	);
	// Never spend more negotiation AP than it takes to make this ship free.
	const consulApFor = (shipId: number) => Math.min(rm.consulAp, data.shipCosts[shipId]?.max_consul_ap ?? 0);
	const credits = $derived($shell?.resource_bar_possessions?.[1]?.amount ?? Infinity);
	const effectiveCost = (shipId: number) =>
		Math.max(0, (data.shipCosts[shipId]?.cost ?? 0) - consulApFor(shipId) * (data.consulApDiscount ?? 0));
	const shipUnlocked = (shipId: number) => (data.hangarMaxLevel ?? 0) >= (REQUIRED_LEVEL[shipId] ?? 1);

	async function submitRequest(shipId: number) {
		rm.loading = true;
		const res = await post('/colony/hangar/request', {
			bay: rm.bay,
			ship_id: shipId,
			use_nexus_credit: rm.useNexusCredit ? 1 : 0,
			consul_ap_spent: consulApFor(shipId)
		});
		rm.loading = false;
		if (!res.ok) return void showToast(fail(res));
		requestDialog?.close();
		showToast(t('colony.hangar_request_ordered'), 'info');
		await onapply(res);
	}

	// ── Missions ────────────────────────────────────────────────────────────

	const missions = $derived(mm.shipKey ? (data.missionCatalog.filter((m) => m.ships.includes(mm.shipKey!)) ?? []) : []);
	const dialogShip = $derived(data.slots.find((s) => s.bay === mm.bay)?.ship ?? null);
	const needsTarget = (m: Mission) => m.target_type != null;
	const picked = (m: Mission) => m.targets?.[parseInt(mm.targets[m.key] ?? '', 10)];
	const readiness = (distance?: number) => (distance === undefined ? null : (dialogShip?.readiness?.[distance] ?? null));

	const yieldOf = (m: Mission, reward: string) => {
		const carried = m.target_type === 'find_tile' ? picked(m)?.carry?.[mm.shipKey ?? ''] : undefined;
		return carried === undefined ? reward : `${carried} ${picked(m)?.res ?? 'RG'}`;
	};

	function targetLabel(m: Mission, tg: Target) {
		if (m.target_type === 'knowledge') return `${tg.label} (Lv ${tg.level})`;
		const field = `(${tg.q}|${tg.r}) Ring ${tg.ring}`;
		return m.target_type === 'find_tile'
			? `${field} · ${t('missions.target_find_yield', { total: tg.carry?.[mm.shipKey ?? ''] ?? 0, res: tg.res ?? 'RG' })}`
			: field;
	}

	// "Wear -6 · condition 14 -> 8" or the blocking line with the repair AP; never greyed out silently.
	function readinessLine(distance?: number) {
		const r = readiness(distance);
		if (!r || !dialogShip) return '';
		const sp = dialogShip.status_points;
		return r.ready
			? t('missions.wear_line', { wear: r.wear, from: sp, to: r.sp_after })
			: t('missions.too_worn_line', { current: sp, wear: r.wear, ap: r.repair_ap });
	}

	const durationChip = (sols: number) =>
		sols === 1 ? t('missions.chip_duration_one') : t('missions.chip_duration', { sols });

	const blockedByWear = (m: Mission) => readiness(m.sol_distance)?.ready === false;
	const missingTarget = (m: Mission) => needsTarget(m) && !picked(m);

	/** Why this mission cannot start right now; null when it can. */
	function hindrance(m: Mission): string | null {
		switch (m.availability) {
			case 'missing_knowledge':
				return t('missions.gate_knowledge_hint', { name: m.gate?.knowledge_label ?? '', level: m.gate?.required_level ?? '' });
			case 'missing_target':
				return t('missions.gate_target_hint');
			case 'missing_ap':
				return t('missions.gate_nav_ap_hint', { available: m.ap_available, required: m.ap_cost });
			case 'missing_organika':
				return t('missions.gate_organika_hint', { available: m.organika_available, required: m.organika });
		}
		if (blockedByWear(m)) return readinessLine(m.sol_distance);
		return missingTarget(m) ? t('missions.pick_target_hint') : null;
	}

	// One click on a difficulty starts the mission.
	async function startMission(m: Mission, difficulty: string) {
		if (mm.loading || hindrance(m)) return;
		const tg = picked(m);
		mm.loading = true;
		const res = await post(`/colony/hangar/${mm.bay}/dispatch`, {
			mission_key: m.key,
			difficulty,
			target: tg ? (m.target_type === 'knowledge' ? { research_id: tg.research_id } : { q: tg.q, r: tg.r }) : null
		});
		mm.loading = false;
		if (!res.ok) return void showToast(fail(res));
		if (m.at_once?.includes(mm.shipKey ?? '')) showToast(t('colony.find_salvaged', { amount: tg?.carry?.[mm.shipKey ?? ''] ?? 0, res: tg?.res ?? 'RG' }), 'info');
		missionDialog?.close();
		await onapply(res);
	}
</script>

<!-- Nexus request dialog (from an empty bay, or from the card of one ship type) -->
<dialog bind:this={requestDialog} class="hangar-request-dialog sol-modal">
	<article>
		<header class="hangar-dialog-header">
			<strong>{t('colony.hangar_nexus_request_title')}</strong>
		</header>
		<div class="hangar-dialog-controls">
			{#if data.canUseNexusCredit}
				<label class="hangar-nexus-toggle">
					<input type="checkbox" role="switch" bind:checked={rm.useNexusCredit} />
					<span>
						<span>{t('colony.hangar_nexus_credit')}</span>
						<small class="hangar-nexus-credit-hint"><ResText text={t(data.creditDueWithRate ? 'colony.hangar_nexus_credit_hint_due' : 'colony.hangar_nexus_credit_hint')} /></small>
						<small class="hangar-nexus-credit-hint">{t('colony.hangar_nexus_credit_trust', { trust: `−${Math.abs(data.creditTrust)}` })}</small>
						{#if data.creditTrustRisk}<small class="hangar-nexus-credit-hint">{t('colony.trust_risk')}</small>{/if}
					</span>
				</label>
			{/if}
			{#if data.creditBlockedSols > 0}
				<small class="hangar-nexus-credit-hint">{data.creditBlockedSols === 1 ? t('colony.hangar_nexus_credit_blocked_one') : t('colony.hangar_nexus_credit_blocked', { sols: data.creditBlockedSols })}</small>
			{/if}
			{#if data.hasAktivierterKonsul && data.verfuegbareVerhandlungsAP > 0}
				<label class="hangar-consul-ap-label">
					<div class="form-row-label">
						<span>{t('colony.hangar_consul_ap_title')}</span>
						<strong><ResText text={rm.consulAp > 0 ? `−${rm.consulAp * data.consulApDiscount} CR` : ''} /></strong>
					</div>
					<input type="range" min="0" max={consulApSliderMax} bind:value={rm.consulAp} />
				</label>
			{/if}
		</div>
		<div class="hangar-ship-btn-list">
			{#each data.shipTypes.filter((s) => !rm.only || s.id === rm.only) as type (type.id)}
				{@const cost = data.shipCosts[type.id]}
				{@const unpaid = !rm.useNexusCredit && credits < effectiveCost(type.id)}
				<button class="hangar-ship-btn" onclick={() => submitRequest(type.id)} disabled={rm.loading || !shipUnlocked(type.id) || unpaid}>
					<span class="hangar-ship-btn-name">{shipLabel(type.name)}</span>
					{#if cost}
						<span class="hangar-ship-btn-meta">
							<span class="hangar-ship-btn-chips">
								<Res res="Cr" amount={effectiveCost(type.id)} class={unpaid ? 'cost-chip--short' : ''} />
								<span class="hangar-mission-chip">{durationChip(rm.useNexusCredit ? 1 : cost.delivery_ticks)}</span>
							</span>
						</span>
					{/if}
					{#if rm.useNexusCredit && shipUnlocked(type.id) && effectiveCost(type.id) > data.debtRoom}
						<span class="hangar-ship-btn-locked-hint hangar-ship-btn-limit">{t('colony.hangar_nexus_credit_limit', { limit: data.debtLimit.toLocaleString(locale) })}</span>
					{/if}
					{#if !shipUnlocked(type.id)}
						<span class="hangar-ship-btn-locked-hint">{t('colony.hangar_request_min_level', { level: REQUIRED_LEVEL[type.id] ?? 1 })}</span>
					{/if}
				</button>
			{/each}
		</div>
		<div class="dialog-actions">
			<button type="button" onclick={() => requestDialog?.close()}>{t('colony.cancel')}</button>
		</div>
	</article>
</dialog>

<!-- Mission dispatch dialog (catalog filtered by the docked ship type) -->
<dialog bind:this={missionDialog} class="hangar-mission-dialog sol-modal">
	<article>
		<header class="hangar-dialog-header">
			<strong>{t('missions.dialog_title')}</strong>
		</header>
		<div class="hangar-mission-list">
			{#if missions.length === 0}<p class="hangar-mission-empty">{t('missions.dialog_no_missions')}</p>{/if}
			{#each missions as m (m.key)}
				{@const why = hindrance(m)}
				<article class="hangar-mission-card" class:hangar-mission-card--locked={m.availability !== 'ok'}>
					<div class="hangar-mission-card-head">
						<span class="hangar-mission-name">{m.name}</span>
						{#if m.family}
							<span class="hangar-mission-family">{t('missions.family_pill', { family: m.family_name ?? '', level: m.family_level ?? 0 })}</span>
						{/if}
					</div>
					<p class="hangar-mission-desc"><ResText text={m.desc} /></p>
					<div class="hangar-mission-chips">
						<span class="hangar-mission-chip"
							>{m.at_once?.includes(mm.shipKey ?? '') ? t('missions.chip_at_once') : durationChip(m.duration)}</span
						>
						{#if !blockedByWear(m)}<span class="hangar-mission-ready-line">{readinessLine(m.sol_distance)}</span>{/if}
					</div>
					{#if m.family_scales && (m.family_level ?? 0) > 0}
						<small class="hangar-mission-yield-note"
							>{t('missions.family_yield_included', { pct: Math.round((m.family_level ?? 0) * data.yieldPerLevelPct) })}</small
						>
					{/if}
					{#if needsTarget(m) && m.availability === 'ok'}
						<label class="hangar-mission-target">
							<span>{t('missions.target_label')}</span>
							<select bind:value={() => mm.targets[m.key] ?? '', (v) => (mm.targets[m.key] = v)}>
								<option value="">{t('missions.select_target')}</option>
								{#each m.targets ?? [] as tg, ti (ti)}
									<option value={String(ti)}>{targetLabel(m, tg)}</option>
								{/each}
							</select>
						</label>
					{/if}
					{#if why}<p class="hangar-mission-gate-hint">{why}</p>{/if}
					<div class="hangar-mission-starts">
						{#each m.difficulty_options ?? [] as opt (opt.key)}
							<button
								type="button"
								class="hangar-mission-start"
								class:hangar-mission-start--single={!m.roll}
								onclick={() => startMission(m, opt.key)}
								disabled={why !== null || mm.loading}
							>
								<strong class="hangar-mission-start__title">{m.roll ? opt.label : t('colony.find_flight')}</strong>
								{#if m.roll}
									<span class="hangar-mission-start__chance"><b>{opt.chance_pct} %</b> {t('missions.difficulty_success')}</span>
								{/if}
								<span class="hangar-mission-start__reward"><ResText text={yieldOf(m, opt.reward_label)} /></span>
								<span class="hangar-mission-costs">
									{#if m.organika > 0}
										<Res res="Or" amount={m.organika} class={m.organika > m.organika_available ? 'cost-chip--short' : ''} />
									{/if}
									<span class="ap-chip ap-cost-chip ap-chip--nav" class:cost-chip--short={m.ap_cost > m.ap_available}>{m.ap_cost} AP</span>
								</span>
							</button>
						{/each}
					</div>
				</article>
			{/each}
		</div>
		<div class="dialog-actions">
			<button type="button" onclick={() => missionDialog?.close()}>{t('colony.cancel')}</button>
		</div>
	</article>
</dialog>
