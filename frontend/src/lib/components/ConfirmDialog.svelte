<script lang="ts">
	import ResText from '#lib/components/ResText.svelte';
	// Themed replacement for window.confirm(); reuses the shared .sol-modal shell.
	import '#lib/styles/dialogs.css';
	import { dialogOut } from '#lib/cardMotion.ts';
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n.ts';

	let {
		title,
		message,
		confirmLabel,
		onconfirm,
		oncancel
	}: { title: string; message: string; confirmLabel: string; onconfirm: () => void; oncancel: () => void } = $props();

	let dialog = $state<HTMLDialogElement>();
	onMount(() => dialog?.showModal());
</script>

<dialog bind:this={dialog} class="sol-modal confirm-dialog" onclose={oncancel} out:dialogOut|global>
	<article>
		<header>
			<h3>{title}</h3>
		</header>
		<p class="confirm-dialog__body"><ResText text={message} /></p>
		<footer class="dialog-actions">
			<button type="button" onclick={oncancel}>{t('colony.cancel')}</button>
			<button type="button" class="dialog-primary" onclick={onconfirm}>{confirmLabel}</button>
		</footer>
	</article>
</dialog>

<style>
	.confirm-dialog__body {
		margin: 0;
		padding: 1rem 1.25rem;
		line-height: 1.5;
	}
</style>
