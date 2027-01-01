<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	import Res from '#lib/components/Res.svelte';
	import '#lib/styles/command_center.css';
	import { onMount } from 'svelte';
	import { page as route } from '$app/state';
	import { showToast } from '#lib/stores/toast.ts';
	import { api, ApiError } from '#lib/stores/api.ts';
	import { refreshShell, shell } from '#lib/stores/shell.ts';
	import { t } from '#lib/i18n.ts';
	import Button from '#lib/components/Button.svelte';
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import { Carousel } from '#lib/carousel.svelte.ts';

	/** Phase 1 has a label only, the run objectives a name and what to do. */
	type Task = { label: string | null; name?: string; text?: string; done: boolean; current: number; target: number; revealed?: boolean };
	type PriceRow = { price: number; base: number };
	type Data = {
		phaseProgress: { phase: number; criteria?: Task[]; objectives?: Task[] };
		stipendTiers: { key: string; cost: number; trust: number }[];
		homeChannel: {
			status: 'ready' | 'open' | 'pause' | 'cut' | 'asked';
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
		nexusRequest: {
			kind: string;
			sols_left: number;
			trust_accepted: number;
			trust_refused: number;
			/** A yes would end the run with the next Sol. */
			trust_risk: boolean;
			terms: Record<'sols' | 'extra' | 'percent' | 'compounds' | 'organics', number>;
		} | null;
		/** Percent on top of every price after a refusal, else 0. */
		nexusSurcharge: number;
		nexusFavours: { kind: string; good: boolean; sols_left: number }[];
		solLimit: number;
		currentSol: number;
		nexusDebt: number;
		nexusDebtMax: number;
		nexusDebtTone: 'neutral' | 'warning' | 'danger';
		damagedBuildings: { building_id: number; instance_id: number; label: string }[];
		lastSolDeltas: Record<string, number> | null;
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
			credits: number;
			upkeep_risk: boolean;
		} | null;
		// Hunger forewarning: ok | draining (stock nearly gone) | short; penalty is null without a science lab.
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
			/** Sols until Regolith or Organika arrive; Werkstoffe come at once. */
			delivery_sols: number;
			resources: Record<string, PriceRow>;
			advantage_view: { lines: { label: string; percent_text: string }[]; hints: string[] };
		};
	};
	type Result = { ok: boolean; message?: string; error?: string; [k: string]: unknown };

	let d = $state<Data | null>(null);
	let loadError = $state('');

	// Three cards side by side; the card titles name them, so there are no tabs (owner 2027-01-01).
	const TABS = ['situation', 'colonists', 'nexus'] as const;
	const cards = new Carousel(TABS.length, { breakpoint: Infinity, swipeMin: 40, gapPx: 12 });
	const plural = (key: string, n: number, name: string) => (n === 1 ? t(`${key}_one`) : t(key, { [name]: n }));

	// Floating cards over the page: securing buildings and buying from the Nexus.
	let sheet = $state<'storm' | 'import' | null>(null);
	let importFor = $state<'supply' | null>(null);
	let good = $state(4);
	let amount = $state(10);
	function openImport(id: number, reason: 'supply' | null = null) {
		good = id;
		importFor = reason;
		sheet = 'import';
	}

	const RES_LABELS: Record<number, string> = {
		3: 'resources.res_regolith',
		4: 'resources.res_werkstoffe',
		5: 'resources.res_organika'
	};
	const BALANCE: [string, string, string][] = [
		['regolith', 'Rg', 'res_regolith'],
		['organika', 'Or', 'res_organika'],
		['werkstoffe', 'Co', 'res_werkstoffe'],
		['credits', 'Cr', 'res_credits'],
		['trust', 'Tr', 'res_trust']
	];
	const RES_CHIPS: Record<number, string> = { 3: 'Rg', 4: 'Co', 5: 'Or' };
	const fmt = (n: number) => n.toLocaleString('de-DE');
	const signed = (n: number) => (n > 0 ? '+' : '') + n;
	const price = (id: number) => d?.nexusImport.resources[id]?.price ?? 0;
	const credits = $derived($shell?.resource_bar_possessions?.[1]?.amount ?? Infinity);
	const cost = $derived((amount || 0) * price(good));
	const locked = $derived((d?.uplinkLevel ?? 0) < 1);
	const lockedText = $derived(t(d?.uplinkBroken ? 'colony.nexus_uplink_broken' : 'colony.nexus_import_uplink_required'));
	const sources = $derived(
		d?.nexusImport.advantage_view.lines.map((l) => `${l.label} ${l.percent_text}`).join(', ') ?? ''
	);
	const tasks = $derived((d?.phaseProgress.phase === 1 ? d.phaseProgress.criteria : d?.phaseProgress.objectives) ?? []);
	const left = $derived(d ? Math.max(0, d.solLimit - d.currentSol) : 0);
	const sendable = $derived(!locked && !!d?.nexusDelivery?.ready && d.nexusDelivery.goods.every((g) => g.have >= g.need));
	const payable = $derived(!locked && !!d?.nexusRepayment?.ready && d.nexusRepayment.credits >= d.nexusRepayment.due);
	const nexusReady = $derived(Number(sendable) + Number(payable) + Number(!!d?.nexusRequest));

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
		if (!res) return;
		showToast(t('colony.stipend_success', { cost: res.cost as number }), 'info');
		load();
	}

	// Home channel: the line of the Uplink Station goes to the colonists, the trust rises with the next Sol.
	async function openHomeChannel() {
		const res = await post('/colony/home-channel', {}, 'colony.home_channel_error');
		if (!res) return;
		showToast(t('colony.home_channel_success'), 'info');
		load();
	}

	// The colonists remember the answer, Nexus returns the favour or holds the refusal against the colony.
	async function answer(accept: boolean) {
		const kind = d?.nexusRequest?.kind;
		const res = await post('/nexus/request', { accept }, 'colony.no_request');
		if (!res) return;
		showToast(t(`colony.request_${kind}_done_${accept ? 'yes' : 'no'}`), 'info');
		load();
	}

	// Werkstoffe arrive at once; Regolith and Organika are paid now and delivered by a later Sol.
	async function buy() {
		if (!amount || amount < 1) return;
		const now = good === 4;
		const res = await post(
			now ? '/colony/nexus/import-compounds' : '/colony/nexus/import-delayed',
			now ? { amount } : { resource_id: good, amount },
			now ? 'colony.nexus_import_error' : 'colony.nexus_import_delayed_error'
		);
		if (!res) return;
		sheet = null;
		const paid = { amount: res.amount as number, cost: res.cost as number };
		showToast(
			now ? t('colony.nexus_import_success', paid) : t('colony.nexus_import_delayed_success', { ...paid, ticks: res.delivery_ticks as number }),
			'info'
		);
		load();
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

	onMount(() => {
		const wanted = TABS.findIndex((name) => name === route.url.searchParams.get('card'));
		if (wanted > 0) cards.goTo(wanted);
		load();
	});
</script>

{#snippet warning(icon: string, title: string, text: string)}
	<i class="bi bi-{icon}" aria-hidden="true"></i>
	<span><strong><ResText text={title} /></strong><ResText {text} /></span>
	<i class="bi bi-chevron-right" aria-hidden="true"></i>
{/snippet}

{#if loadError}<p class="error load-error" role="alert">{loadError}</p>{/if}

{#if d}
	<div class="cc-page">
		<h1 class="sr-only">{t('command_center.nav_label')}</h1>
		<div class="carousel-wrapper" {@attach cards.attach}>
			<div class="cc-room" aria-hidden="true"><div style={cards.roomStyle}></div></div>
			<button class="carousel-arrow" onclick={cards.prev} disabled={cards.index === 0} aria-label={t('lobby.guide_prev')}>&#8249;</button>
			<!-- svelte-ignore a11y_no_static_element_interactions (swipe is a touch shortcut; the tabs do the same) -->
			<div class="carousel-viewport" ontouchstart={cards.touchstart} ontouchmove={cards.touchmove} ontouchend={cards.touchend}>
				<div class="carousel-track" style={cards.trackStyle}>
					<!-- 1: how the run stands, what needs attention, what to do -->
					<article class="cc-card">
						<h2 class="cc-card-title">{t('command_center.tab_situation')}</h2>
						<p class="cc-stat">{left === 0 ? t('command_center.sols_left_none') : plural('command_center.sols_left', left, 'count')}</p>

						{#if d.foodOutlook.status !== 'ok'}
							{@const food = d.foodOutlook}
							<button type="button" class="cc-warning plain" onclick={() => openImport(5, 'supply')}>
								{#if food.status === 'short'}
									{@render warning(
										'exclamation-triangle',
										t('command_center.warn_food_short', { unfed: food.unfed, need: food.need }),
										food.penalty === null ? t('colony.food_outlook_penalty_unknown') : t('colony.food_outlook_penalty', { penalty: food.penalty })
									)}
								{:else}
									{@render warning('exclamation-triangle', plural('command_center.warn_food_draining', food.sols_left ?? 0, 'sols'), t('command_center.warn_food_harvest'))}
								{/if}
							</button>
						{/if}
						{#if d.stormFront}
							<button type="button" class="cc-warning plain" onclick={() => (sheet = 'storm')}>
								{@render warning('wind', plural('command_center.warn_storm', d.stormFront.sols_left, 'sols'), t('colony.storm_front_cap', { left: d.stormFront.cap_left }))}
							</button>
						{/if}
						{#if d.damagedBuildings.length}
							{@const first = d.damagedBuildings[0]}
							<a class="cc-warning plain" href="/colony?building={first.building_id}&instance={first.instance_id}">
								{@render warning(
									'tools',
									plural('command_center.warn_damage', d.damagedBuildings.length, 'count'),
									[...new Set(d.damagedBuildings.map((b) => b.label))].join(', ')
								)}
							</a>
						{/if}

						<h3 class="cc-card-sub">{t('command_center.tasks_title')}</h3>
						<ul class="cc-tasks">
							{#each tasks as task, i (i)}
								{@const hidden = d.phaseProgress.phase !== 1 && !task.revealed}
								<li class:cc-task--done={task.done}>
									<div>
										{#if hidden}{t('colony.sol_report_phase2_objective_hidden')}
										{:else}
											<strong><ResText text={task.name ?? task.label ?? ''} /></strong>
											{#if task.text && !task.done}<span><ResText text={task.text} /></span>{/if}
										{/if}
									</div>
									{#if task.done}<i class="bi bi-check-lg" role="img" aria-label={t('command_center.task_done')}></i>
									{:else if !hidden}<span class="cc-task-count">{task.current}/{task.target}</span>{/if}
								</li>
							{/each}
						</ul>

						<h3 class="cc-card-sub">{t('command_center.balance_title')}</h3>
						{#if d.lastSolDeltas === null}
							<p class="cc-card-hint">{t('command_center.balance_none')}</p>
						{:else}
							{@const deltas = d.lastSolDeltas}
							<ul class="cc-balance">
								{#each BALANCE.filter(([key]) => key !== 'trust' || d?.trustNumbersVisible) as [key, chip, name] (key)}
									{@const delta = deltas[key] ?? 0}
									<li class:cc-good={delta > 0} class:cc-bad={delta < 0}>
										<Res res={chip} plain label="" amount={signed(delta)} title={t(`resources.${name}`)} />
									</li>
								{/each}
							</ul>
						{/if}
					</article>

					<!-- 2: the colonists -->
					<article class="cc-card">
						<h2 class="cc-card-title">{t('command_center.tab_colonists')}</h2>
						<!-- Home channel (GDD §14) -->
						<section class="cc-section">
							<h3 class="cc-card-sub">{t('colony.home_channel_title')}</h3>
							{#if locked}
								<p class="cc-card-hint cc-card-hint--warning"><ResText text={t(d.uplinkBroken ? 'colony.nexus_uplink_broken' : 'colony.home_channel_locked')} /></p>
							{:else if d.homeChannel.status === 'open'}
								<p class="cc-card-hint">{plural('colony.home_channel_left', d.homeChannel.sols_left, 'sols')}</p>
							{:else if d.homeChannel.status === 'cut'}
								<p class="cc-card-hint cc-card-hint--warning">{t('colony.home_channel_cut', { sol: d.homeChannel.next_sol })}</p>
							{:else if d.homeChannel.status === 'asked'}
								<p class="cc-card-hint cc-card-hint--warning">{t('colony.home_channel_asked')}</p>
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
							{#if !locked && !['cut', 'asked'].includes(d.homeChannel.status)}
								<p class="cc-chip-row">
									<Res res="Cr" amount="−{d.homeChannel.relay}" />
									<span class="ap-chip ap-chip--trust-pos">+{d.homeChannel.trust} {t('resources.res_trust')}</span>
									{t('colony.home_channel_per_sol')}
								</p>
							{/if}
							<Button disabled={busy || locked || d.homeChannel.status !== 'ready'} onclick={openHomeChannel}>{t('colony.home_channel_button')}</Button>
						</section>

						{#if d.trustEvents.length}
							<h3 class="cc-card-sub">{t('command_center.trust_events_title')}</h3>
							<ul class="cc-list">
								{#each d.trustEvents as e, i (i)}
									<li class="cc-list-item">
										<span>
											{t('command_center.widget_trust_events_sol', { sol: e.tick + 1 })}: <ResText text={e.description} />
											{#if e.following?.length}
												<small class="cc-card-hint"
													>{t('command_center.widget_trust_events_following', { values: e.following.map(signed).join(', ') })}</small
												>
											{/if}
										</span>
										{#if e.delta !== undefined}
											<span class="ap-chip {e.delta > 0 ? 'ap-chip--trust-pos' : e.delta < 0 ? 'ap-chip--trust-neg' : 'ap-chip--trust-neu'}"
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

						<div class="cc-card-foot">
							<h3 class="cc-card-sub">{t('colony.stipend_dialog_title')}</h3>
							<p class="cc-card-hint">{t('colony.stipend_dialog_hint')}</p>
							<div class="stipend-tiers">
								{#each d.stipendTiers as tier (tier.key)}
									<button class="stipend-tier-btn" disabled={busy || credits < tier.cost} onclick={() => stipend(tier.key)}>
										<strong>{t(`colony.stipend_tier_${tier.key}`)}</strong>
										<Res res="Cr" label="" amount={tier.cost} class={credits < tier.cost ? 'cost-chip--short' : ''} />
										<span class="ap-chip ap-chip--trust-pos" title={t('resources.res_trust')}
											><span class="ap-label"><span class="sr-only">{t('resources.res_trust')}</span></span>+{tier.trust}</span
										>
									</button>
								{/each}
							</div>
						</div>
					</article>

					<!-- 3: everything between the colony and the Nexus -->
					<article class="cc-card">
						<h2 class="cc-card-title">{t('command_center.tab_nexus')}</h2>
						{#if locked}<p class="cc-card-hint cc-card-hint--warning"><ResText text={lockedText} /></p>{/if}

						{#if d.nexusRequest}
							{@const ask = d.nexusRequest}
							<section class="cc-section">
								<h3 class="cc-card-sub">{t('colony.request_title')}</h3>
								<p class="cc-request">„{t(`colony.request_${ask.kind}_ask`)}“</p>
								{#each [true, false] as yes (yes)}
									{@const trust = yes ? ask.trust_accepted : ask.trust_refused}
									<div class="cc-answer">
										<p>
											<ResText text={t(`colony.request_${ask.kind}_${yes ? 'yes' : 'no'}`, ask.terms)} />
											<span class="ap-chip ap-chip--trust-{trust < 0 ? 'neg' : 'pos'}"
												>{t('colony.request_trust', { trust: trust < 0 ? `−${-trust}` : `+${trust}` })}</span
											>
										</p>
										{#if yes && ask.trust_risk}<p class="cc-card-hint cc-card-hint--warning">{t('colony.trust_risk')}</p>{/if}
										<Button disabled={busy} onclick={() => answer(yes)}>{t(yes ? 'colony.request_yes' : 'colony.request_no')}</Button>
									</div>
								{/each}
								<p class="cc-card-hint" class:cc-card-hint--warning={ask.sols_left === 1}>{plural('colony.request_left', ask.sols_left, 'sols')}</p>
							</section>
						{/if}

						{#if d.nexusFavours.length}
							<section class="cc-section">
								<h3 class="cc-card-sub">{t('colony.favour_title')}</h3>
								<ul class="cc-list">
									{#each d.nexusFavours as f (f.kind)}
										<li class="cc-list-item">
											<span class:cc-good={f.good}>{t(`colony.favour_${f.kind}_${f.good ? 'yes' : 'no'}`)}</span>
											<span>{plural('colony.favour_left', f.sols_left, 'sols')}</span>
										</li>
									{/each}
								</ul>
							</section>
						{/if}

						{#if d.nexusDelivery}
							{@const order = d.nexusDelivery}
							<section class="cc-section">
								<h3 class="cc-card-sub">{t('colony.nexus_delivery_title')}</h3>
								<p class="cc-stat">{t('colony.nexus_delivery_progress', { done: order.done, target: order.target })}</p>
								<p class="cc-card-hint">{t('colony.nexus_delivery_hint', { interval: order.interval })}</p>
								<p class="cc-chip-row">
									{#each order.goods as g (g.resource_id)}
										<Res res={RES_CHIPS[g.resource_id]} amount="{fmt(g.have)} / {fmt(g.need)}" class={g.have < g.need ? 'res-chip--danger' : ''} />
									{/each}
								</p>
								<!-- The warning only matters while sending is actually possible. -->
								{#if sendable && order.hunger_risk}<p class="cc-card-hint cc-card-hint--warning">{t('colony.nexus_delivery_hunger_warning')}</p>{/if}
								{#if !order.ready}<p class="cc-card-hint">{t('colony.nexus_delivery_next', { sol: order.next_sol })}</p>{/if}
								<Button disabled={busy || !sendable} onclick={deliver}>{t('colony.nexus_delivery_confirm')}</Button>
							</section>
						{/if}

						{#if d.nexusRepayment}
							{@const loan = d.nexusRepayment}
							{@const repaid = loan.loan.done >= loan.loan.target}
							<section class="cc-section">
								<h3 class="cc-card-sub">{t('colony.nexus_repayment_title')}</h3>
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
								{#if loan.arrears > 0}<p class="cc-card-hint cc-card-hint--warning">{t('colony.nexus_repayment_arrears', { due: fmt(loan.due), arrears: fmt(loan.arrears) })}</p>{/if}
								{#if payable && loan.upkeep_risk}<p class="cc-card-hint cc-card-hint--warning">{t('colony.nexus_repayment_upkeep_warning')}</p>{/if}
								{#if !loan.ready}<p class="cc-card-hint">{t('colony.nexus_repayment_next', { sol: loan.next_sol })}</p>{/if}
								<Button disabled={busy || !payable} onclick={repay}>
									{t(repaid ? 'colony.nexus_repayment_confirm_share' : 'colony.nexus_repayment_confirm')}
									<Res res="Cr" amount={fmt(loan.due)} class={loan.credits < loan.due ? 'res-chip--danger' : ''} />
								</Button>
							</section>
						{/if}

						{#if d.nexusDebt > 0}
							<section class="cc-section">
								<div class="cc-nexus-debt-label">
									<h3 class="cc-card-sub">{t('command_center.widget_run_nexus_debt')}</h3>
									<Res res="Cr" amount={fmt(d.nexusDebt)} class={d.nexusDebtTone !== 'neutral' ? `res-chip--${d.nexusDebtTone}` : ''} />
								</div>
								<div class="cc-nexus-debt-bar">
									<div
										class="cc-nexus-debt-bar-fill cc-nexus-debt-bar-fill--{d.nexusDebtTone}"
										style="width: {Math.min(100, d.nexusDebtMax > 0 ? (d.nexusDebt / d.nexusDebtMax) * 100 : 0)}%"
									></div>
								</div>
								<p class="cc-card-hint">{t('command_center.widget_run_nexus_debt_limit', { limit: fmt(d.nexusDebtMax) })}</p>
							</section>
						{/if}

						<div class="cc-card-foot">
							<Button disabled={locked} onclick={() => openImport(4)}>{t('command_center.import_open')}</Button>
						</div>
					</article>
				</div>
			</div>
			<button class="carousel-arrow" onclick={cards.next} disabled={cards.index >= cards.count - 1} aria-label={t('lobby.guide_next')}>&#8250;</button>
		</div>
		<div class="carousel-dots">
			{#each TABS as name, i (name)}
				<button class="carousel-dot" class:carousel-dot--active={cards.index === i} onclick={() => cards.goTo(i)} aria-label={t(`command_center.tab_${name}`)}>
					{#if name === 'nexus' && nexusReady}<span class="tab-count" role="img" aria-label={t('command_center.tab_nexus_ready')}>{nexusReady}</span>{/if}
				</button>
			{/each}
		</div>
	</div>

	{#if d.stormFront}
		{@const front = d.stormFront}
		<MobileSheet open={sheet === 'storm'} card fit title={t('colony.storm_front_title')} onclose={() => (sheet = null)}>
			<div class="cc-sheet">
				<p>{plural('colony.storm_front_lead', front.sols_left, 'sols')}</p>
				<p>{t('colony.storm_front_cap', { left: front.cap_left })}</p>
				<ul class="cc-secure">
					{#each front.buildings as b (b.building_id + '-' + b.instance_id)}
						<li>
							<ResText text={b.label} />
							{#if b.secured}
								<span class="cc-good"><i class="bi bi-check-lg" aria-hidden="true"></i> {t('colony.storm_front_secured')}</span>
							{:else}
								<Button disabled={busy || front.cap_left < 1} onclick={() => secure(b.building_id, b.instance_id)}>
									{t('colony.storm_front_secure')}
									<span class="ap-chip ap-cost-chip" aria-hidden="true">{front.secure_cost} AP</span>
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
		</MobileSheet>
	{/if}

	<MobileSheet open={sheet === 'import'} card fit title={t('command_center.import_open')} onclose={() => (sheet = null)}>
		{@const row = d.nexusImport.resources[good]}
		<div class="cc-sheet">
			{#if importFor === 'supply'}<p><ResText text={t('colony.food_outlook_hint')} /></p>{/if}
			{#if locked}<p class="cc-card-hint--warning"><ResText text={lockedText} /></p>{/if}
			<div class="cc-goods" role="group" aria-label={t('command_center.import_title')}>
				{#each [3, 5, 4] as id (id)}
					<button type="button" class="plain-tab" class:plain-tab--active={good === id} aria-pressed={good === id} onclick={() => (good = id)}
						>{t(RES_LABELS[id])}</button
					>
				{/each}
			</div>
			<p class="cc-price">
				{#if row.price < row.base}<s>{row.base}</s>{/if}
				<strong><ResText text={t('colony.nexus_import_price_each', { price: row.price })} /></strong>
			</p>
			{#if sources}<p class="cc-card-hint">{t('colony.nexus_import_price_sources', { sources })}</p>{/if}
			{#if d.nexusSurcharge}<p class="cc-card-hint--warning">{t('colony.nexus_import_surcharge', { percent: d.nexusSurcharge })}</p>{/if}
			{#each d.nexusImport.advantage_view.hints as hint, i (i)}<p class="cc-card-hint"><ResText text={hint} /></p>{/each}
			<p>{good === 4 ? t('command_center.import_now') : t('command_center.import_later', { sols: d.nexusImport.delivery_sols })}</p>
			<label class="cc-amount">
				{t('colony.nexus_import_delayed_amount')}
				<input type="number" inputmode="numeric" min="1" max="9999" bind:value={amount} />
			</label>
			<Button disabled={busy || locked || !amount || amount < 1 || credits < cost} onclick={buy}>
				{t(good === 4 ? 'colony.nexus_import_confirm' : 'colony.nexus_import_delayed_confirm')}
				<Res res="Cr" amount={fmt(cost)} class={credits < cost ? 'cost-chip--short' : ''} />
			</Button>
		</div>
	</MobileSheet>
{/if}

<style>
	.load-error {
		padding: var(--space-md);
	}
</style>
