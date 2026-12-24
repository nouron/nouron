<script lang="ts">
	// Message of the last action, below the header so it never covers the buttons at the foot of a card.
	import { fade } from 'svelte/transition';
	import ResText from '#lib/components/ResText.svelte';
	import { toast } from '#lib/stores/toast.ts';
</script>

{#key $toast}
	{#if $toast}
		<!-- A popover, shown anew for every message: that puts it above an open native dialog. -->
		<div
			class="toast toast--{$toast.type}"
			popover="manual"
			role={$toast.type === 'error' ? 'alert' : 'status'}
			{@attach (el: HTMLElement) => el.showPopover()}
			out:fade={{ duration: 200 }}
		>
			<ResText text={$toast.msg} />
		</div>
	{/if}
{/key}

<style>
	.toast {
		position: fixed;
		inset: calc(max(var(--app-header-h), 60px) + 0.75rem) auto auto 50%;
		transform: translateX(-50%);
		width: max-content;
		max-width: min(24rem, 100vw - 2rem);
		margin: 0;
		padding: 0.6rem 1rem;
		border: 1px solid var(--color-border-strong);
		border-left: 3px solid var(--tone);
		border-radius: var(--bevel-sm);
		background: var(--face-bar);
		box-shadow: var(--shadow-flyout);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.4;
		color: var(--color-text-primary);
		pointer-events: none;
		animation: ds-page-in 0.2s var(--ease-out);
	}
	.toast--error {
		--tone: var(--color-danger);
	}
	.toast--info {
		--tone: var(--color-success);
	}
</style>
