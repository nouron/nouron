<script lang="ts">
	// First-visit explanation for screens without a card carousel (techtree, cantina, data archive): the same info card,
	// opened once as a floating card. Confirming, tapping beside it or swiping it away all count as read.
	import MobileSheet from '#lib/components/MobileSheet.svelte';
	import InfoCard from '#lib/components/InfoCard.svelte';
	import { t } from '#lib/i18n.ts';
	import { dismissHint } from '#lib/stores/shell.ts';

	let { screen, ondismiss }: { screen: string; ondismiss: () => void } = $props();
	let open = $state(true);

	function close() {
		if (!open) return;
		open = false;
		ondismiss();
		void dismissHint(`visit_${screen}`);
	}
</script>

<MobileSheet {open} title={t(`colony.first_visit_${screen}_title`)} onclose={close} card fit bare captioned>
	<div class="info-sheet"><InfoCard {screen} ondismiss={close} /></div>
</MobileSheet>

<style>
	.info-sheet {
		width: 100%;
	}
</style>
