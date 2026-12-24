<script lang="ts">
	// Shown once when a milestone building is finished (B4).
	import { cardIn, cardOut } from '#lib/cardMotion.ts';
	import { backCloses } from '#lib/backCloses.svelte.ts';
	import Typed from '#lib/components/Typed.svelte';
	import { t } from '#lib/i18n.ts';

	let { popup, onclose }: { popup: { title: string; text: string } | null; onclose: () => void } = $props();
	backCloses(() => popup !== null, () => onclose());
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

{#if popup}
	<div class="first-visit-popup">
		<div class="first-visit-popup__card" role="dialog" aria-modal="true" in:cardIn out:cardOut>
			<div class="first-visit-popup__icon" aria-hidden="true">ℹ</div>
			<div class="first-visit-popup__body">
				<p class="first-visit-popup__title">{popup.title}</p>
				<p class="first-visit-popup__text"><Typed text={popup.text} names /></p>
			</div>
			<button class="first-visit-popup__dismiss" type="button" onclick={onclose}>
				{t('colony.first_visit_dismiss')}
			</button>
		</div>
	</div>
{/if}
