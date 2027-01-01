<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	import Res from '#lib/components/Res.svelte';
	import '#lib/styles/command_center.css';
	import '#lib/styles/colony-view.css';
	import { onMount } from 'svelte';
	import { showToast } from '#lib/stores/toast.ts';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { refreshShell, shell } from '#lib/stores/shell.ts';
	import { t } from '#lib/i18n.ts';
	import Button from '#lib/components/Button.svelte';

	type Criterion = { label: string; done: boolean; current: number; target: number; revealed?: boolean };
	type PriceRow = { price: number; base: number };
	type Data = {
		colonists: { colonists: number; employed: number; free: number; unfilled: number };
		phaseProgress: { phase: number; criteria?: Criterion[]; objectives?: Criterion[] };
		stipendTiers: { key: string; cost: number; trust: number }[];
		homeChannel: {
			status: 'ready' | 'open' | 'pause';
			sols_left: number;
			next_sol: number;
			trust: number;
			fading: number;
			relay: number;
			total: number;
			sols: number;
			fade: number;
			mood_now: string;
			mood_then: string | null;
			debt_risk: boolean;
		};
		solLimit: number;
		currentSol: number;
		nexusDebt: number;
		nexusDebtMax: number;
		nexusDebtTone: 'neutral' | 'warning' | 'danger';
		totalBuildings: number;
		damagedBuildings: {
			building_id: number;
			instance_id: number;
			building_key: string;
			label: string;
			status_points: number;
			max_status_points: number;
			tile_x: number | null;
			tile_y: number | null;
		}[];
		lastSolDeltas: Record<string, number> | null;
		advisors: { type_key: string | null; name: string; rank_name: string; ap_per_tick: number }[];
		// T59 F3: amounts (delta, following, sum, cap) only with a science lab (trustNumbersVisible).
		trustEvents: { tick: number; description: string; delta?: number; following?: number[] }[];
		trustEventsSum?: number;
		trustEventCap?: number | null;
		trustNumbersVisible: boolean;
		uplinkLevel: number;
		uplinkBroken: boolean;
		// Run objective "Nexus-Lieferauftrag": null unless drawn and open.
		nexusDelivery: {
			done: number;
			target: number;
			interval: number;
			ready: boolean;
			next_sol: number;
			goods: { resource_id: number; need: number; have: number }[];
			hunger_risk: boolean;
		} | null;
		// Run objective "Nexus-Darlehen ablösen": null unless drawn and open.
		nexusRepayment: {
			done: number;
			target: number;
			interval: number;
			ready: boolean;
			next_sol: number;
			rate: number;
			due: number;
			arrears: number;
			loan: { done: number; target: number };
			share: { done: number; target: number };
			debt: number;
			debt_after: number;
			credits: number;
			upkeep_risk: boolean;
		} | null;
		// Hunger forewarning: status ok | draining | short; penalty is null without a science lab.
		foodOutlook: {
			status: 'ok' | 'draining' | 'short';
			sols_left: number | null;
			unfed: number;
			need: number;
			penalty: number | null;
		};
		// Storm front: lead time, AP cost per building and the buildings that can be secured.
		stormFront: {
			sols_left: number;
			secure_cost: number;
			cap_left: number;
			buildings: { building_id: number; instance_id: number; building_key: string; label: string; secured: boolean }[];
		} | null;
		nexusImport: {
			resources: Record<string, PriceRow>;
			advantage_view: { lines: { label: string; percent_text: string }[]; hints: string[] };
		};
	};
	type Result = { ok: boolean; message?: string; error?: string; [k: string]: unknown };

	let d = $state<Data | null>(null);
	let loadError = $state('');
	let importAmount = $state(10);
	let delayedResource = $state(3);
	let delayedAmount = $state(10);

	const RES_LABELS: Record<number, string> = {
		3: 'resources.res_regolith',
		4: 'resources.res_werkstoffe',
		5: 'resources.res_organika'
	};
	const BALANCE: [string, string][] = [
		['regolith', 'res_regolith'],
		['werkstoffe', 'res_werkstoffe'],
		['organika', 'res_organika'],
		['credits', 'res_credits'],
		['trust', 'res_trust']
	];
	const RES_CHIPS: Record<number, string> = { 3: 'Rg', 4: 'Co', 5: 'Or' };
	const fmt = (n: number) => n.toLocaleString('de-DE');
	const signed = (n: number) => (n > 0 ? '+' : '') + n;
	const price = (id: number) => d?.nexusImport.resources[id]?.price ?? 0;
	const credits = $derived($shell?.resource_bar_possessions?.[1]?.amount ?? Infinity);
	const importCost = $derived((importAmount || 0) * price(4));
	const delayedCost = $derived((delayedAmount || 0) * price(delayedResource));
	const locked = $derived((d?.uplinkLevel ?? 0) < 1);
	const lockedText = $derived(t(d?.uplinkBroken ? 'colony.nexus_uplink_broken' : 'colony.nexus_import_uplink_required'));
	const sources = $derived(
		d?.nexusImport.advantage_view.lines.map((l) => `${l.label} ${l.percent_text}`).join(', ') ?? ''
	);


	// Locks every purchase button while a request runs: a double click must not pay twice.
	let busy = $state(false);
	async function post(path: string, body: object, errorKey: string): Promise<Result | null> {
		if (busy) return null;
		busy = true;
		const res: Result = await api<Result>(path, { method: 'POST', body, allowError: true })
			.catch(() => ({ ok: false, message: t('colony.network_error') }))
			.finally(() => (busy = false));
		if (res.ok) {
			refreshShell();
			return res;
		}
		showToast(res.message ?? res.error ?? t(errorKey), 'error');
		return null;
	}

	// Kolonisten-Zulage: the trust effect lands with the next Sol; credits change now.
	async function stipend(tier: string) {
		const res = await post('/colony/stipend', { tier }, 'colony.stipend_error');
		if (res) showToast(t('colony.stipend_success', { cost: res.cost as number }), 'info');
	}

	// Home channel: the line of the Uplink Station goes to the colonists, the trust rises with the next Sol.
	async function openHomeChannel() {
		const res = await post('/colony/home-channel', {}, 'colony.home_channel_error');
		if (!res) return;
		showToast(t('colony.home_channel_success'), 'info');
		await load();
	}

	async function importCompounds() {
		if (!importAmount || importAmount < 1) return;
		const res = await post('/colony/nexus/import-compounds', { amount: importAmount }, 'colony.nexus_import_error');
		if (res) showToast(t('colony.nexus_import_success', { amount: res.amount as number, cost: res.cost as number }), 'info');
	}

	// Delayed import: paid now, delivered after N Sols by the game tick.
	async function importDelayed() {
		if (!delayedAmount || delayedAmount < 1) return;
		const res = await post(
			'/colony/nexus/import-delayed',
			{ resource_id: delayedResource, amount: delayedAmount },
			'colony.nexus_import_delayed_error'
		);
		if (res)
			showToast(
				t('colony.nexus_import_delayed_success', {
					amount: res.amount as number,
					ticks: res.delivery_ticks as number,
					cost: res.cost as number
				}),
				'info'
			);
	}

	// Goods leave at once; the card, stocks and objective counter are reloaded.
	async function deliver() {
		const res = await post('/colony/nexus/deliver', {}, 'colony.nexus_delivery_error');
		if (!res) return;
		const { done, target } = res.delivery as { done: number; target: number };
		showToast(t('colony.nexus_delivery_success', { done, target }), 'info');
		load();
	}

	// Credits and Nexus debt change at once; the header chips follow via refreshShell().
	async function repay() {
		const res = await post('/colony/nexus/repay', {}, 'colony.nexus_repayment_error');
		if (!res) return;
		const { done, target, paid } = res.repayment as { done: number; target: number; paid: number };
		showToast(t('colony.nexus_repayment_success', { done, target, amount: fmt(paid) }), 'info');
		load();
	}

	// AP is spent at once; the card reloads to show the building as secured.
	async function secure(buildingId: number, instanceId: number) {
		const res = await post('/colony/building/secure', { building_id: buildingId, instance_id: instanceId }, 'colony.network_error');
		if (res) load();
	}

	function load() {
		api<Data>('/command-center')
			.then((r) => (d = r))
			.catch((e) => {
				if (!(e instanceof ApiError && e.status === 401)) loadError = String(e.message ?? e);
			});
	}

	onMount(load);
</script>

{#snippet prices(ids: number[])}
	{#if d}
		<ul class="cc-nexus-prices">
			{#each ids as id (id)}
				{@const row = d.nexusImport.resources[id]}
				<li class="cc-nexus-price">
					<span class="cc-nexus-price-name">{t(RES_LABELS[id])}</span>
					{#if row.price < row.base}<s class="cc-nexus-price-base">{row.base}</s>{/if}
					<strong class="cc-nexus-price-final"><ResText text={t('colony.nexus_import_price_each', { price: row.price })} /></strong>
				</li>
			{/each}
		</ul>
		{#if sources}
			<p class="cc-card-hint cc-nexus-price-sources">{t('colony.nexus_import_price_sources', { sources })}</p>
		{/if}
		{#each d.nexusImport.advantage_view.hints as hint, i (i)}
			<p class="cc-card-hint cc-nexus-price-hint"><ResText text={hint} /></p>
		{/each}
	{/if}
{/snippet}

{#if loadError}<p class="error load-error" role="alert">{loadError}</p>{/if}

{#if d}
	<div class="cc-dashboard">
		<h1 class="sr-only">{t('command_center.nav_label')}</h1>
		<!-- Widget 1: phase goals -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('command_center.widget_phase_title')}</h3>
			<ul class="phase-dialog-criteria">
				{#each (d.phaseProgress.phase === 1 ? d.phaseProgress.criteria : d.phaseProgress.objectives) ?? [] as c, i (i)}
					{@const hidden = d.phaseProgress.phase !== 1 && !c.revealed}
					<li class="phase-criteria__item" class:phase-criteria__item--done={c.done}>
						<span class="phase-criteria__check">{c.done ? '✓' : '○'}</span>
						<span class="phase-criteria__label">{hidden ? t('colony.sol_report_phase2_objective_hidden') : c.label}</span>
						{#if !c.done && !hidden}<span class="phase-criteria__count">{c.current}/{c.target}</span>{/if}
					</li>
				{/each}
			</ul>
		</article>

		<!-- Widget 1b: run objective delivery order, only while it is open -->
		{#if d.nexusDelivery}
			{@const order = d.nexusDelivery}
			{@const sendable = !locked && order.ready && order.goods.every((g) => g.have >= g.need)}
			<article class="cc-card">
				<h3 class="cc-card-title">{t('colony.nexus_delivery_title')}</h3>
				<p class="cc-stat">{t('colony.nexus_delivery_progress', { done: order.done, target: order.target })}</p>
				<p class="cc-card-hint">{t('colony.nexus_delivery_hint', { interval: order.interval })}</p>
				<p class="cc-chip-row">
					{#each order.goods as good (good.resource_id)}
						<Res
							res={RES_CHIPS[good.resource_id]}
							amount="{fmt(good.have)} / {fmt(good.need)}"
							class={good.have < good.need ? 'res-chip--danger' : ''}
						/>
					{/each}
				</p>
				{#if locked}<p class="cc-card-hint cc-card-hint--warning"><ResText text={lockedText} /></p>{/if}
				<!-- The warning only matters while sending is actually possible. -->
				{#if sendable && order.hunger_risk}<p class="cc-card-hint cc-card-hint--warning">{t('colony.nexus_delivery_hunger_warning')}</p>{/if}
				{#if !order.ready}<p class="cc-card-hint">{t('colony.nexus_delivery_next', { sol: order.next_sol })}</p>{/if}
				<Button disabled={busy || !sendable} onclick={deliver}>{t('colony.nexus_delivery_confirm')}</Button>
			</article>
		{/if}

		<!-- Widget 1e: storm front, only while a warning is pending -->
		{#if d.stormFront}
			{@const front = d.stormFront}
			<article class="cc-card">
				<h3 class="cc-card-title">{t('colony.storm_front_title')}</h3>
				<p class="cc-card-hint cc-card-hint--warning">
					{front.sols_left === 1 ? t('colony.storm_front_lead_one') : t('colony.storm_front_lead', { sols: front.sols_left })}
				</p>
				<p class="cc-card-hint">{t('colony.storm_front_cap', { left: front.cap_left })}</p>
				<ul class="cc-list">
					{#each front.buildings as b (b.building_id + '-' + b.instance_id)}
						<li class="cc-list-item">
							<span>
								<ResText text={b.label} />
							</span>
							{#if b.secured}
								<span>{t('colony.storm_front_secured')}</span>
							{:else}
								<Button disabled={busy || front.cap_left < 1} onclick={() => secure(b.building_id, b.instance_id)}>
									{t('colony.storm_front_secure')}
									<span class="ap-chip ap-cost-chip" aria-hidden="true">{front.secure_cost} AP</span>
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			</article>
		{/if}

		<!-- Widget 1d: hunger forewarning, only while the harvest does not cover the need -->
		{#if d.foodOutlook.status !== 'ok'}
			{@const food = d.foodOutlook}
			<article class="cc-card">
				<h3 class="cc-card-title">{t('colony.food_outlook_title')}</h3>
				{#if food.status === 'short'}
					<p class="cc-stat cc-card-hint--warning">{t('colony.food_outlook_short', { unfed: food.unfed, need: food.need })}</p>
					<p class="cc-card-hint cc-card-hint--warning">
						{food.penalty === null ? t('colony.food_outlook_penalty_unknown') : t('colony.food_outlook_penalty', { penalty: food.penalty })}
					</p>
				{:else}
					<p class="cc-card-hint">
						{food.sols_left === 1 ? t('colony.food_outlook_draining_one') : t('colony.food_outlook_draining', { sols: food.sols_left ?? 0 })}
					</p>
				{/if}
				<p class="cc-card-hint"><ResText text={t('colony.food_outlook_hint')} /></p>
			</article>
		{/if}

		<!-- Widget 1c: run objective loan repayment, only while it is open -->
		{#if d.nexusRepayment}
			{@const loan = d.nexusRepayment}
			{@const repaid = loan.loan.done >= loan.loan.target}
			{@const payable = !locked && loan.ready && loan.credits >= loan.due}
			<article class="cc-card">
				<h3 class="cc-card-title">{t('colony.nexus_repayment_title')}</h3>
				<dl class="cc-instalments">
					<div>
						<dt>{t('colony.nexus_repayment_loan')}</dt>
						<dd>
							{#if repaid}<i class="bi bi-check-lg" aria-hidden="true"></i> {t('colony.nexus_repayment_loan_done')}
							{:else}{t('colony.nexus_repayment_progress', loan.loan)}{/if}
						</dd>
					</div>
					<div>
						<dt>{t('colony.nexus_repayment_share')}</dt>
						<dd>{t('colony.nexus_repayment_progress', loan.share)}</dd>
					</div>
				</dl>
				<p class="cc-card-hint">{t('colony.nexus_repayment_hint', { interval: loan.interval })}</p>
				{#if loan.debt > 0}<p class="cc-card-hint">{t('colony.nexus_repayment_debt', { debt: fmt(loan.debt), after: fmt(loan.debt_after) })}</p>{/if}
				{#if loan.arrears > 0}<p class="cc-card-hint cc-card-hint--warning">{t('colony.nexus_repayment_arrears', { due: fmt(loan.due), arrears: fmt(loan.arrears) })}</p>{/if}
				{#if locked}<p class="cc-card-hint cc-card-hint--warning"><ResText text={lockedText} /></p>{/if}
				{#if payable && loan.upkeep_risk}<p class="cc-card-hint cc-card-hint--warning">{t('colony.nexus_repayment_upkeep_warning')}</p>{/if}
				{#if !loan.ready}<p class="cc-card-hint">{t('colony.nexus_repayment_next', { sol: loan.next_sol })}</p>{/if}
				<Button disabled={busy || !payable} onclick={repay}>
					{t(repaid ? 'colony.nexus_repayment_confirm_share' : 'colony.nexus_repayment_confirm')}
					<Res res="Cr" amount={fmt(loan.due)} class={loan.credits < loan.due ? 'res-chip--danger' : ''} />
				</Button>
			</article>
		{/if}

		<!-- Widget 2: Kolonisten-Zulage -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('colony.stipend_dialog_title')}</h3>
			<p class="cc-card-hint">{t('colony.stipend_dialog_hint')}</p>
			<div class="stipend-tiers">
				{#each d.stipendTiers as tier (tier.key)}
					<button class="stipend-tier-btn" disabled={busy || credits < tier.cost} onclick={() => stipend(tier.key)}>
						<strong>{t(`colony.stipend_tier_${tier.key}`)}</strong>
						<span class="cc-chip-row">
							<Res res="Cr" amount={tier.cost} class={credits < tier.cost ? 'cost-chip--short' : ''} />
							<span class="ap-chip ap-chip--trust-pos">+{tier.trust} {t('resources.res_trust')}</span>
						</span>
					</button>
				{/each}
			</div>
		</article>

		<!-- Widget 2a: home channel (GDD §14) -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('colony.home_channel_title')}</h3>
			{#if d.uplinkLevel < 1}
				<p class="cc-card-hint cc-card-hint--warning">
					<ResText text={t(d.uplinkBroken ? 'colony.nexus_uplink_broken' : 'colony.home_channel_locked')} />
				</p>
			{:else if d.homeChannel.status === 'open'}
				<p class="cc-card-hint">
					{d.homeChannel.sols_left === 1 ? t('colony.home_channel_left_one') : t('colony.home_channel_left', { sols: d.homeChannel.sols_left })}
				</p>
			{:else if d.homeChannel.status === 'pause'}
				<p class="cc-card-hint">
					{t('colony.home_channel_pause', { sol: d.homeChannel.next_sol })}
					{#if d.homeChannel.fading > 0}{t('colony.home_channel_fading')}{/if}
				</p>
			{:else}
				<p class="cc-card-hint">{t('colony.home_channel_hint', { sols: d.homeChannel.sols, total: fmt(d.homeChannel.total), fade: d.homeChannel.fade })}</p>
				{#if d.homeChannel.mood_then}
					<p class="cc-card-hint">
						{t('colony.home_channel_mood', { now: t(`trust.band_${d.homeChannel.mood_now}`), then: t(`trust.band_${d.homeChannel.mood_then}`) })}
					</p>
				{/if}
				{#if d.homeChannel.debt_risk}<p class="cc-card-hint cc-card-hint--warning">{t('colony.home_channel_debt_warning')}</p>{/if}
			{/if}
			<button
				class="stipend-tier-btn"
				disabled={busy || d.uplinkLevel < 1 || d.homeChannel.status !== 'ready'}
				onclick={openHomeChannel}
			>
				<strong>{t('colony.home_channel_button')}</strong>
				{#if d.uplinkLevel > 0}
					<span class="cc-chip-row">
						<Res res="Cr" amount={`−${d.homeChannel.relay}`} />
						<span class="ap-chip ap-chip--trust-pos">+{d.homeChannel.trust} {t('resources.res_trust')}</span>
						{t('colony.home_channel_per_sol')}
					</span>
				{/if}
			</button>
		</article>

		<!-- Widget 2b: colonists -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('command_center.widget_colonists_title')}</h3>
			<p class="cc-stat">
				{t('command_center.widget_colonists_line', { colonists: d.colonists.colonists, employed: d.colonists.employed })}
			</p>
			<p class="cc-card-hint">
				{t('command_center.widget_colonists_free', { free: d.colonists.free })}
				{#if d.colonists.unfilled > 0}· {t('command_center.widget_colonists_unfilled', { count: d.colonists.unfilled })}{/if}
			</p>
		</article>

		<!-- Widget 3: run progress -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('command_center.widget_run_title')}</h3>
			<p class="cc-stat">{t('command_center.widget_run_sol', { current: d.currentSol, limit: d.solLimit })}</p>
			<p class="cc-card-hint">{t('command_center.widget_run_remaining', { count: Math.max(0, d.solLimit - d.currentSol) })}</p>
			<div class="cc-nexus-debt">
				<div class="cc-nexus-debt-label">
					<span>{t('command_center.widget_run_nexus_debt')}</span>
					{#if d.nexusDebt > 0}
						<Res
							res="Cr"
							amount={fmt(d.nexusDebt)}
							class={d.nexusDebtTone !== 'neutral' ? `res-chip--${d.nexusDebtTone}` : ''}
						/>
					{:else}<span>{t('command_center.widget_run_nexus_debt_none')}</span>{/if}
				</div>
				{#if d.nexusDebt > 0}
					<div class="cc-nexus-debt-bar">
						<div
							class="cc-nexus-debt-bar-fill cc-nexus-debt-bar-fill--{d.nexusDebtTone}"
							style="width: {Math.min(100, d.nexusDebtMax > 0 ? (d.nexusDebt / d.nexusDebtMax) * 100 : 0)}%"
						></div>
					</div>
					<p class="cc-card-hint">{t('command_center.widget_run_nexus_debt_limit', { limit: fmt(d.nexusDebtMax) })}</p>
				{/if}
			</div>
		</article>

		<!-- Widget 4: maintenance backlog -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('command_center.widget_maintenance_title')}</h3>
			{#if d.damagedBuildings.length === 0}
				<p class="cc-card-hint">{t('command_center.widget_maintenance_none')}</p>
			{:else}
				<p class="cc-stat">
					{t('command_center.widget_maintenance_count', { count: d.damagedBuildings.length, total: d.totalBuildings })}
				</p>
				<ul class="cc-list">
					{#each d.damagedBuildings as b (b.building_id + '-' + b.instance_id)}
						<li class="cc-list-item">
							<span>
								<ResText text={b.label} />
								({b.tile_x}, {b.tile_y})
							</span>
							<span class="cc-list-item-danger"
								>{t('command_center.widget_maintenance_status', { sp: b.status_points, max: b.max_status_points })}</span
							>
						</li>
					{/each}
				</ul>
			{/if}
		</article>

		<!-- Widget 5: net balance of the last Sol -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('command_center.widget_balance_title')}</h3>
			{#if d.lastSolDeltas === null}
				<p class="cc-card-hint">{t('command_center.widget_balance_none')}</p>
			{:else}
				{@const deltas = d.lastSolDeltas}
				<p class="cc-card-hint">{t('command_center.widget_balance_intro')}</p>
				<ul class="cc-list">
					{#each BALANCE.filter(([key]) => key !== 'trust' || d?.trustNumbersVisible) as [key, lang] (key)}
						{@const delta = deltas[key] ?? 0}
						<li class="cc-list-item">
							<span>{t(`resources.${lang}`)}</span>
							<span class:cc-list-item-good={delta > 0} class:cc-list-item-danger={delta < 0}>{signed(delta)}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</article>

		<!-- Widget 6: advisors overview -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('command_center.widget_advisors_title')}</h3>
			{#if d.advisors.length === 0}
				<p class="cc-card-hint">{t('command_center.widget_advisors_none')}</p>
			{:else}
				<p class="cc-stat">{t('command_center.widget_advisors_count', { count: d.advisors.length })}</p>
				<ul class="cc-list">
					{#each d.advisors as a, i (i)}
						<li class="cc-list-item">
							<span>
								<ResText text={a.name} />
								({a.rank_name})
							</span>
							<span class="ap-chip">+{a.ap_per_tick} AP</span>
						</li>
					{/each}
				</ul>
			{/if}
			<a href="/advisors" class="cc-card-link">{t('command_center.widget_advisors_link')}</a>
		</article>

		<!-- Widget 7: trust events acting on the next Sol -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('command_center.widget_trust_events_title')}</h3>
			{#if d.trustEvents.length === 0}
				<p class="cc-card-hint">{t('command_center.widget_trust_events_none')}</p>
			{:else}
				<ul class="cc-list">
					{#each d.trustEvents as e, i (i)}
						<li class="cc-list-item">
							<span>
								{t('command_center.widget_trust_events_sol', { sol: e.tick + 1 })} — <ResText text={e.description} />
								{#if e.following?.length}
									<small class="cc-card-hint"
										>{t('command_center.widget_trust_events_following', { values: e.following.map(signed).join(', ') })}</small
									>
								{/if}
							</span>
							{#if e.delta !== undefined}
								<span
									class="ap-chip {e.delta > 0 ? 'ap-chip--trust-pos' : e.delta < 0 ? 'ap-chip--trust-neg' : 'ap-chip--trust-neu'}"
									>{signed(e.delta)}</span
								>
							{/if}
						</li>
					{/each}
					{#if d.trustEventsSum !== undefined}
						{@const sum = d.trustEventsSum}
						{@const cap = d.trustEventCap ?? null}
						<li class="cc-list-item">
							<strong>{t('command_center.widget_trust_events_sum')}</strong>
							<span>
								{signed(sum)}
								{#if cap !== null && Math.abs(sum) >= cap}
									<small class="cc-card-hint">{t('command_center.widget_trust_events_capped', { cap })}</small>
								{/if}
							</span>
						</li>
					{/if}
				</ul>
				{#if !d.trustNumbersVisible}
					<p class="cc-card-hint"><ResText text={t('resources.popup_trust_numbers_locked')} /></p>
				{/if}
			{/if}
		</article>

		<!-- Widget 8: Nexus import (Werkstoffe), from Uplink-Station Lv1; always shown so the option is known. -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('colony.nexus_import_title')}</h3>
			<p class="cc-card-hint">{t('colony.nexus_import_hint')}</p>
			{#if locked}<p class="cc-card-hint cc-card-hint--warning"><ResText text={lockedText} /></p>{/if}
			{@render prices([4])}
			<div class="nexus-import-controls">
				<input
					type="number"
					min="1"
					max="9999"
					bind:value={importAmount}
					class="nexus-import-amount"
					disabled={locked}
					aria-label={t('colony.nexus_import_amount')}
				/>
				<Button disabled={busy || locked || !importAmount || importAmount < 1 || credits < importCost} onclick={importCompounds}>
					{t('colony.nexus_import_confirm')}
					<Res res="Cr" amount={importCost} class={credits < importCost ? 'cost-chip--short' : ''} />
				</Button>
			</div>
		</article>

		<!-- Widget 9: delayed Nexus import (Regolith/Organika): paid now, delivered after some Sols. -->
		<article class="cc-card">
			<h3 class="cc-card-title">{t('colony.nexus_import_delayed_title')}</h3>
			<p class="cc-card-hint">{t('colony.nexus_import_delayed_hint')}</p>
			{#if locked}<p class="cc-card-hint cc-card-hint--warning"><ResText text={lockedText} /></p>{/if}
			{@render prices([3, 5])}
			<div class="nexus-import-controls">
				<select
					bind:value={delayedResource}
					class="nexus-import-resource"
					disabled={locked}
					aria-label={t('colony.nexus_import_delayed_resource')}
				>
					<option value={3}>{t('colony.resource_regolith')}</option>
					<option value={5}>{t('resources.res_organika')}</option>
				</select>
				<input
					type="number"
					min="1"
					max="9999"
					bind:value={delayedAmount}
					class="nexus-import-amount"
					disabled={locked}
					aria-label={t('colony.nexus_import_delayed_amount')}
				/>
				<Button disabled={busy || locked || !delayedAmount || delayedAmount < 1 || credits < delayedCost} onclick={importDelayed}>
					{t('colony.nexus_import_delayed_confirm')}
					<Res res="Cr" amount={delayedCost} class={credits < delayedCost ? 'cost-chip--short' : ''} />
				</Button>
			</div>
		</article>
	</div>
{/if}

<style>
	.load-error {
		padding: var(--space-md);
	}
	.nexus-import-controls :global(.btn) {
		margin-left: auto;
	}
</style>
