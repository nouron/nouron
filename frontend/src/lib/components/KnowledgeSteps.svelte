<script lang="ts">
	// Progress of a knowledge level as steps: reached ones filled, open ones hollow. The words are the same with and
	// without a lab; what stands beside them (lab hint or exact numbers) comes from the card.
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n.ts';

	let { level, progress, children }: { level: number; progress: number | null; children: Snippet } = $props();

	const current = $derived(progress ?? 0);
	const steps = $derived([
		level > 0 ? t('techtree.step_level_done', { level }) : t('techtree.step_unexplored'),
		...[1, 2, 3].map((n) => t(`knowledge.rough_progress_${n}`)),
		t('techtree.step_level_done', { level: level + 1 })
	]);
</script>

<div class="knowledge-steps" data-progress={current}>
	<div>
		<span class="steps-label">{t('techtree.preview_bonus_label')}</span>
		<ol>
			{#each steps as label, i (i)}
				<li class:reached={i <= current} aria-current={i === current ? 'step' : undefined}>{label}</li>
			{/each}
		</ol>
	</div>
	<div class="knowledge-steps__side">{@render children()}</div>
</div>

<style>
	.steps-label {
		font-size: 0.64rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--color-text-secondary);
	}
	.knowledge-steps {
		display: grid;
		grid-template-columns: 1.3fr 1fr;
		gap: 1rem;
		align-items: center;
		isolation: isolate;
	}
	ol {
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		--step: var(--color-text-primary);
		position: relative;
		padding: 0 0 0.45rem 1.5rem;
		font-size: 0.8rem;
		line-height: 1.2rem;
		color: var(--color-text-secondary);
	}
	li:last-child {
		padding-bottom: 0;
	}
	/* The dot; its line runs down to the next one, however many lines the label takes. */
	li::before {
		content: '';
		position: absolute;
		z-index: 1;
		left: 0;
		top: 0.2rem;
		box-sizing: border-box;
		width: 0.8rem;
		height: 0.8rem;
		border: 2px solid var(--step);
		border-radius: 50%;
		corner-shape: round;
		background: var(--color-bg);
	}
	li:not(:last-child)::after {
		content: '';
		position: absolute;
		left: calc(0.4rem - 1px);
		top: 0.6rem;
		bottom: -0.6rem;
		width: 2px;
		background: var(--color-text-primary);
	}
	li:has(+ .reached)::after {
		background: var(--color-accent);
	}
	li.reached {
		--step: var(--color-accent);
	}
	li.reached::before {
		background: var(--color-accent);
	}
	li[aria-current] {
		font-weight: 700;
		color: var(--color-text-primary);
	}
	.knowledge-steps__side {
		font-size: 0.8rem;
		line-height: 1.45;
		color: var(--color-text-secondary);
	}
	.knowledge-steps__side :global(p) {
		margin: 0 0 0.4rem;
	}
</style>
