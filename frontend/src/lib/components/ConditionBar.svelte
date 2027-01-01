<script module lang="ts">
	/** Same thresholds as in an encounter (game.encounter.*), for buildings and ships. */
	export type Limits = { criticalThresholdPct: number; damagedThresholdPct: number };
	export const toneOf = (share: number, limits: Limits) =>
		share < limits.criticalThresholdPct ? 'danger' : share < limits.damagedThresholdPct ? 'warning' : 'neutral';
</script>

<script lang="ts">
	// The condition of a building or ship: one segment per point, coloured by how bad it is.
	import '#lib/styles/building-card.css';
	import { t } from '#lib/i18n.ts';

	let { points, max, limits, ghost = 0 }: {
		points: number;
		max: number;
		limits: Limits;
		/** Points the next repair would add. */
		ghost?: number;
	} = $props();
	const whole = $derived(Math.floor(points));
	const label = $derived(`${t('colony.condition_label')}: ${whole} / ${max}`);
</script>

<div class="building-card__bar building-card__bar--{toneOf(points / max, limits)}" role="img" aria-label={label} title={label}>
	{#each { length: max }, i (i)}
		<span class="btn-seg" class:btn-seg--filled={i < whole} class:btn-seg--ghost={i >= whole && i < whole + ghost}></span>
	{/each}
</div>
