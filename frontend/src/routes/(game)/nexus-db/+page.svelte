<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	import Res from '#lib/components/Res.svelte';
	// The core concepts in short.
	import '#lib/styles/nexusdb.css';
	import { onMount } from 'svelte';
	import { api } from '#lib/stores/api.ts';
	import { t } from '#lib/i18n.ts';
	import InfoSheet from '#lib/components/InfoSheet.svelte';

	const CONCEPTS = ['focus', 'supply', 'trust', 'sol', 'ap', 'decay', 'repair', 'nexus', 'colonists'];
	/** An effect with its total at every level. */
	type Archived = { label: string; values: string[] };
	type BuildingEntry = {
		key: string;
		label: string;
		description: string;
		requires: { cc_level: number | null; building: { label: string; level: number } | null };
		max_level: number;
		supply_cost: number;
		placement_cost: Record<string, number>;
		levels: { level: number; ap: number; regolith: number; unlocks: string[] }[];
		effects: Archived[];
		is_path: boolean;
	};
	type Req = { label: string; level: number };
	type AssetEntry = {
		key: string;
		label: string;
		description: string;
		requires: Req[];
		max_level?: number;
		levels: { level: number; ap?: number; unlocks: string[] }[];
		effects: Archived[];
		focus_building?: string | null;
		ranks?: { rank: number; cost: number; upkeep: number }[];
		hire_cost?: number;
	};
	type Tab = 'concepts' | 'buildings' | 'knowledge' | 'ships' | 'advisors';
	const TABS: Tab[] = ['concepts', 'buildings', 'knowledge', 'ships', 'advisors'];
	let firstVisit = $state(false);
	let buildings = $state<BuildingEntry[]>([]);
	let assets = $state<Record<'knowledge' | 'ships' | 'advisors', AssetEntry[]>>({ knowledge: [], ships: [], advisors: [] });
	let tab = $state<Tab>('concepts');
	onMount(() => {
		api<{ first_visit: boolean; buildings: BuildingEntry[]; knowledge: AssetEntry[]; ships: AssetEntry[]; advisors: AssetEntry[] }>('/nexus-db')
			.then((d) => {
				firstVisit = d.first_visit;
				buildings = d.buildings ?? [];
				assets = { knowledge: d.knowledge ?? [], ships: d.ships ?? [], advisors: d.advisors ?? [] };
			})
			.catch(() => {});
	});

	const reqText = (rs: Req[]) =>
		rs.map((r) => t('nexusdb.building_requires_building', { name: r.label, level: r.level })).join(', ') || t('nexusdb.building_requires_none');

	const requirement = (b: BuildingEntry) =>
		[
			b.requires.cc_level ? t('nexusdb.building_requires_cc', { level: b.requires.cc_level }) : '',
			b.requires.building
				? t('nexusdb.building_requires_building', { name: b.requires.building.label, level: b.requires.building.level })
				: ''
		]
			.filter(Boolean)
			.join(', ') || t('nexusdb.building_requires_none');

	// resource_id -> short label (3 Regolith, 4 Werkstoffe)
	const RES: Record<string, string> = { '3': 'Rg', '4': 'Wk' };
	const placing = (b: BuildingEntry) =>
		Object.entries(b.placement_cost)
			.map(([id, n]) => `${n} ${RES[id] ?? id}`)
			.join(' + ') || t('nexusdb.building_cost_free');
</script>

{#snippet gains(effects: Archived[], levels: { level: number; unlocks: string[] }[], step = t('nexusdb.building_col_level'))}
	{@const ship = tab === 'ships'}
	{#if effects.length}
		<table class="nexusdb-levels nexusdb-levels--effects">
			<caption>{t(ship ? 'techtree.detail_ship_facts' : 'nexusdb.knowledge_col_effect')}</caption>
			{#if !ship}
				<thead>
					<tr>
						<th>{step}</th>
						{#each levels as l (l.level)}<th>{l.level}</th>{/each}
					</tr>
				</thead>
			{/if}
			<tbody>
				{#each effects as e (e.label)}
					<tr><th scope="row"><ResText text={e.label} /></th>{#each e.values as v, i (i)}<td>{v}</td>{/each}</tr>
				{/each}
			</tbody>
		</table>
	{/if}
	{#if levels.some((l) => l.unlocks.length)}
		<table class="nexusdb-levels">
			<caption>{t(ship ? 'techtree.detail_ship_missions' : 'nexusdb.building_unlocks')}</caption>
			<tbody>
				{#each levels.filter((l) => l.unlocks.length) as l (l.level)}
					<tr>{#if !ship}<th scope="row">{step} {l.level}</th>{/if}<td><ResText text={l.unlocks.join(', ')} /></td></tr>
				{/each}
			</tbody>
		</table>
	{/if}
{/snippet}

{#if firstVisit}<InfoSheet screen="nexusdb" ondismiss={() => (firstVisit = false)} />{/if}
<div class="nexusdb-page">
	<h1 class="sr-only">{t('colony.nav_nexusdb')}</h1>
	<div class="tab-bar nexusdb-tabs" role="tablist">
		{#each TABS as k (k)}
			<button type="button" role="tab" class="plain-tab" class:plain-tab--active={tab === k} aria-selected={tab === k} onclick={() => (tab = k)}>{t(`nexusdb.tab_${k}`)}</button>
		{/each}
	</div>
	{#if tab === 'concepts'}
		<div class="nexusdb-accordion">
			{#each CONCEPTS as c (c)}
				<details class="nexusdb-item">
					<summary class="nexusdb-item-title">{t(`nexusdb.concept_${c}_title`)}</summary>
					<p class="nexusdb-item-body"><ResText text={t(`nexusdb.concept_${c}_body`)} /></p>
				</details>
			{/each}
		</div>
	{:else if tab === 'buildings'}
		<div class="nexusdb-accordion">
			{#each buildings as b (b.key)}
				<details class="nexusdb-item">
					<summary class="nexusdb-item-title"><span>{b.label}{#if b.is_path}<small class="nexusdb-path">{' · ' + t('colony.focus_' + b.key)}</small>{/if}</span></summary>
					<div class="nexusdb-item-body">
						<p><ResText text={b.description} except={b.label} /></p>
						{#if b.is_path}<p class="nexusdb-focus-note">{t('nexusdb.building_focus_note')}</p>{/if}
						<dl class="nexusdb-facts">
							<dt>{t('nexusdb.building_requires')}</dt>
							<dd><ResText text={requirement(b)} /></dd>
							<dt>{t('nexusdb.building_max_level')}</dt>
							<dd>{b.max_level}</dd>
						</dl>
						<table class="nexusdb-levels">
							<caption>{t('nexusdb.building_levels')}</caption>
							<thead>
								<tr>
									<th>{t('nexusdb.building_col_level')}</th><th>{t('nexusdb.building_col_ap')}</th><th>{t('nexusdb.building_col_regolith')}</th>
								</tr>
							</thead>
							<tbody>
								<tr><th scope="row">{t('nexusdb.building_cost_place')}</th><td colspan="2">{placing(b)}</td></tr>
								{#each b.levels as l (l.level)}
									<tr><td>{l.level}</td><td>{l.ap}</td><td>{l.regolith}</td></tr>
								{/each}
								<tr><th scope="row">{t('nexusdb.building_colonists')}</th><td colspan="2">{b.supply_cost}</td></tr>
							</tbody>
						</table>
						{@render gains(b.effects, b.levels)}
					</div>
				</details>
			{/each}
		</div>
	{:else}
		<div class="nexusdb-accordion">
			{#each assets[tab] as a (a.key)}
				<details class="nexusdb-item">
					<summary class="nexusdb-item-title"><span>{a.label}</span></summary>
					<div class="nexusdb-item-body">
						<p><ResText text={a.description} except={a.label} /></p>
						<dl class="nexusdb-facts">
							<dt>{t('nexusdb.building_requires')}</dt>
							<dd><ResText text={reqText(a.requires)} /></dd>
							{#if a.focus_building}
								<dt>{t('nexusdb.advisor_focus')}</dt>
								<dd><ResText text={t('techtree.' + a.focus_building)} /></dd>
							{/if}
							{#if a.max_level}
								<dt>{t('nexusdb.building_max_level')}</dt>
								<dd>{a.max_level}</dd>
							{/if}
						</dl>
						{#if a.max_level}
							<table class="nexusdb-levels">
								<caption>{t('nexusdb.building_levels')}</caption>
								<thead>
									<tr><th>{t('nexusdb.building_col_level')}</th><th>{t('nexusdb.building_col_ap')}</th></tr>
								</thead>
								<tbody>
									{#each a.levels as l (l.level)}
										<tr><td>{l.level}</td><td>{l.ap}</td></tr>
									{/each}
								</tbody>
							</table>
						{/if}
						{#if a.ranks?.length}
							<table class="nexusdb-levels">
								<caption>{t('nexusdb.advisor_ranks')}</caption>
								<thead>
									<tr>
										<th>{t('nexusdb.advisor_col_rank')}</th><th>{t('nexusdb.advisor_col_cost')}</th><th>{t('nexusdb.advisor_col_upkeep')}</th>
									</tr>
								</thead>
								<tbody>
									{#each a.ranks as r (r.rank)}
										<tr>
											<td>{r.rank}</td>
											<td>{r.cost} <small>({t(r.rank === 1 ? 'nexusdb.advisor_cost_hire' : 'nexusdb.advisor_cost_promotion')})</small></td>
											<td>{r.upkeep}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						{/if}
						{@render gains(a.effects, a.levels, a.ranks ? t('nexusdb.advisor_col_rank') : t('nexusdb.building_col_level'))}
					</div>
				</details>
			{/each}
		</div>
	{/if}
</div>

