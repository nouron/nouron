<script lang="ts">
	// Offline build: a screen whose endpoints are not ported yet.
	import { t } from '#lib/i18n.ts';
</script>

<p class="coming-soon">
	<i class="bi bi-hourglass-split"></i>
	{t('colony.local_coming_soon')}
</p>

<style>
	.coming-soon {
		max-width: 32rem;
		margin: 30vh auto 0;
		padding: 0 var(--space-md);
		text-align: center;
		color: var(--color-text-secondary);
	}
</style>
