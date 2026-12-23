<script lang="ts">
	// Detail sheet for a tile, tech or advisor, the same at every width. Plain role="dialog" (not a native
	// <dialog>) on purpose, so toasts (z-index 500) stay visible above it. It fills the room between the header rows
	// and the bottom navigation, which both stay in reach, hence not modal.
	import { tick, untrack, type Snippet } from 'svelte';
	import { beforeNavigate, pushState } from '$app/navigation';
	import { page } from '$app/state';
	import { t } from '#lib/i18n.ts';
	import { swipeDismiss } from '#lib/swipeDismiss.ts';
	import { cardIn, cardOut, scrimIn, scrimOut, type Fling } from '#lib/cardMotion.ts';

	let {
		open,
		title,
		onclose,
		returnFocus,
		bodyClass = '',
		card = false,
		captioned = false,
		fit = false,
		bottom = false,
		bare = false,
		children
	}: {
		open: boolean;
		title: string;
		onclose: () => void;
		/** Element to focus after closing when the opener is no longer focusable (e.g. an SVG tile). */
		returnFocus?: () => HTMLElement | null | undefined;
		bodyClass?: string;
		/** Card look (like the advisor card): floats with a margin, no title bar or X; a tap beside it closes. */
		card?: boolean;
		/** The content shows the title itself (as caption over its picture); the sheet then only keeps it for screen readers. */
		captioned?: boolean;
		/** Card height follows its content (centred) instead of filling the screen. */
		fit?: boolean;
		/** With `fit`: sit at the bottom edge (a small sheet for little content) instead of the middle. */
		bottom?: boolean;
		/** The content brings its own card (e.g. the advisor card): no frame, no title bar. */
		bare?: boolean;
		children: Snippet;
	} = $props();

	let closeBtn = $state<HTMLButtonElement>();
	let opener: HTMLElement | null = null;
	const titleId = `sheet-title-${Math.random().toString(36).slice(2, 8)}`;

	// Open/close side effects: remember opener, lock body scroll, move focus in; undo on close.
	$effect(() => {
		if (!open) return;
		opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		tick().then(() => closeBtn?.focus({ preventScroll: true }));
		return () => {
			document.body.style.overflow = prevOverflow;
			const target = opener && opener !== document.body && opener.isConnected ? opener : returnFocus?.();
			target?.focus?.({ preventScroll: true });
		};
	});

	// Phone back button / back swipe closes the sheet instead of leaving the page: opening adds a
	// shallow history entry; going back past it closes, closing by X/Esc removes it again.
	// `onTop` turns true once our entry is the current one (page.state updates after pushState).
	let pushed = false;
	let onTop = false;
	// Leaving by the navigation below the sheet: the history.back() of the cleanup would cancel that move.
	let leaving = $state(false);
	beforeNavigate((nav) => {
		if (nav.type === 'popstate') return;
		pushed = onTop = false;
		// A tap on this page's own navigation tile stays here: just close.
		if (open && nav.to?.url.pathname === nav.from?.url.pathname) onclose();
		else leaving = true;
	});
	$effect(() => {
		if (!open) return;
		untrack(() => pushState('', { ...page.state, sheet: titleId }));
		pushed = true;
		return () => {
			if (pushed && onTop && untrack(() => page.state.sheet) === titleId) history.back();
			pushed = onTop = false;
		};
	});
	$effect(() => {
		const current = page.state.sheet === titleId;
		if (!open || !pushed) return;
		if (current) onTop = true;
		else if (onTop) {
			pushed = onTop = false;
			onclose();
		}
	});

	// Card look: swipe the card away (lib/swipeDismiss.ts). The card follows the finger while it moves.
	let dragX = $state(0);
	let fling = $state<Fling>(null);
	const swipe = swipeDismiss({
		enabled: () => card,
		onDrag: (dx) => (dragX = dx),
		onDismiss: (dx, dy) => {
			fling = { dx, dy };
			onclose();
		}
	});

	function onKeydown(e: KeyboardEvent) {
		if (!open || e.key !== 'Escape') return;
		// A native modal on top (leveldown/confirm) handles its own Esc.
		if (document.querySelector('dialog[open]')) return;
		e.preventDefault();
		e.stopPropagation();
		onclose();
	}
</script>

<svelte:window onkeydowncapture={onKeydown} />

{#if open}
	<div
		class="mobile-sheet"
		class:mobile-sheet--card={card}
		class:mobile-sheet--fit={card && fit}
		class:mobile-sheet--bare={card && bare}
		class:mobile-sheet--bottom={card && fit && bottom}
		role="dialog"
		aria-labelledby={titleId}
	>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Esc and the hidden close button do the same) -->
		<div class="mobile-sheet__scrim" onclick={() => card && onclose()} in:scrimIn|global out:scrimOut|global={{ skip: leaving }}></div>
		<!-- svelte-ignore a11y_no_static_element_interactions (swipe is an extra way to close; Esc and the hidden close button stay) -->
		<div
			class="mobile-sheet__frame"
			class:mobile-sheet__frame--drag={dragX !== 0}
			style:translate={dragX ? `${dragX}px 0` : undefined}
			in:cardIn|global
			out:cardOut|global={{ fling, skip: leaving }}
			onoutroend={() => {
				dragX = 0;
				fling = null;
			}}
			ontouchstart={swipe.touchstart}
			ontouchmove={swipe.touchmove}
			ontouchend={swipe.touchend}
			ontouchcancel={swipe.touchcancel}
		>
			<header class="mobile-sheet__head" class:mobile-sheet__head--hidden={card && captioned}>
				<h2 id={titleId} class="mobile-sheet__title">{title}</h2>
				<button type="button" class="mobile-sheet__close" bind:this={closeBtn} onclick={onclose} aria-label={t('colony.sheet_close')}>
					<span aria-hidden="true">&#x2715;</span>
				</button>
			</header>
			<div class="mobile-sheet__body {bodyClass}">
				{@render children()}
			</div>
		</div>
	</div>
{/if}

<style>
	.mobile-sheet {
		position: fixed;
		/* Between header and navigation; both heights are measured by the (game) layout. */
		inset: var(--app-header-h) var(--page-gutter) var(--app-bottom-h);
		z-index: 190; /* below the header (250) and the navigation: their popovers open over the sheet */
		display: flex;
		flex-direction: column;
		overflow: clip; /* the card slides in and out behind the header and the navigation */
		pointer-events: none; /* only scrim and card take clicks, so nothing blocks the page while they leave */
	}
	.mobile-sheet__scrim {
		position: absolute;
		inset: 0;
		background: #fff;
		pointer-events: auto;
	}
	.mobile-sheet__frame {
		position: relative;
		pointer-events: auto;
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	.mobile-sheet__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-sm, 0.5rem);
		flex-shrink: 0;
		padding: 0 0.5rem 0 1rem;
		min-height: 48px;
		border-bottom: 2px solid var(--color-accent);
	}
	.mobile-sheet__title {
		/* Same as .card-caption__title. */
		margin: 0;
		font: 600 1.15rem/1.3 var(--font-body);
		letter-spacing: 0.03em;
		text-transform: none;
		min-width: 0;
		overflow-wrap: break-word;
	}
	.mobile-sheet__close {
		flex-shrink: 0;
		width: 44px;
		height: 44px;
		margin: 0;
		padding: 0;
		display: grid;
		place-items: center;
		font-size: 1.2rem;
		line-height: 1;
		background: transparent;
		border: 1px solid var(--color-border-strong, #d0d0dc);
		border-radius: 4px;
		color: var(--color-anthracite, #333);
	}
	/* Card look: the sheet stays the touch area, the card floats on it. No X: tap beside the card, back swipe or Esc. */
	.mobile-sheet--card {
		padding: 0.75rem;
	}
	.mobile-sheet--card .mobile-sheet__scrim {
		background: rgba(20, 20, 30, 0.4);
	}
	.mobile-sheet__frame {
		transition: translate 0.18s ease-out;
	}
	.mobile-sheet--fit .mobile-sheet__frame {
		flex: 0 1 auto;
		margin: auto 0;
	}
	.mobile-sheet--card.mobile-sheet--bare .mobile-sheet__frame {
		background: none;
		border: none;
		box-shadow: none;
		overflow: visible;
	}
	.mobile-sheet--bare .mobile-sheet__head {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		padding: 0;
		border: 0;
	}
	.mobile-sheet--bottom .mobile-sheet__frame {
		margin: auto 0 0;
	}
	.mobile-sheet--fit .mobile-sheet__body {
		flex: 0 1 auto;
	}
	.mobile-sheet__frame--drag {
		transition: none;
	}
	.mobile-sheet--card .mobile-sheet__frame {
		width: 100%;
		max-width: 34rem;
		margin-inline: auto;
		background: #fff;
		border: 1px solid var(--color-border-strong, #d0d0dc);
		border-radius: 6px;
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
		overflow: hidden;
	}
	.mobile-sheet--card .mobile-sheet__close {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%); /* stays focusable for keyboard and screen readers, not visible */
		border: 0;
	}
	.mobile-sheet--card .mobile-sheet__head {
		min-height: 0;
		padding: 0.6rem 1rem;
		border-bottom: none; /* no fixed line under the heading on the card */
	}
	.mobile-sheet--card .mobile-sheet__head--hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		padding: 0;
		border: 0;
	}
	.mobile-sheet__body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
</style>
