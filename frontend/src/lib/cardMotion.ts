import { cubicIn, cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';

// How every floating card comes and goes, in two steps: the page darkens, then the card slides up from below. Closing
// runs the other way round; a card that was swiped away leaves in the direction of the swipe. The card never fades.
// Native dialogs do the same in CSS (controls.css, "Cards come and go"); keep the times there in step with these.
const SCRIM = 150;
const CARD_IN = 280;
const CARD_OUT = 220;

/** Where a swipe let go of the card: dx/dy of the finger. */
export type Fling = { dx: number; dy: number } | null;

const ms = (n: number) => (prefersReducedMotion.current ? 0 : n);

export const scrimIn = (_node: Element) => ({ duration: ms(SCRIM), css: (t: number) => `opacity: ${t}` });
export const scrimOut = (_node: Element, { skip = false } = {}) => ({
	delay: skip ? 0 : ms(CARD_OUT),
	duration: skip ? 0 : ms(SCRIM),
	css: (t: number) => `opacity: ${t}`
});

export const cardIn = (node: Element) => {
	const below = window.innerHeight - node.getBoundingClientRect().top;
	return { delay: ms(SCRIM), duration: ms(CARD_IN), easing: cubicOut, css: (_t: number, u: number) => `translate: 0 ${u * below}px` };
};

/** `skip`: the page itself is being left, nothing to wait for. */
export const cardOut = (node: Element, { fling = null, skip = false }: { fling?: Fling; skip?: boolean } = {}) => {
	const box = node.getBoundingClientRect();
	const sideways = !!fling && Math.abs(fling.dx) > Math.abs(fling.dy);
	// The card already sits where the finger let go (x only); from there it leaves the screen.
	const from = sideways ? fling.dx : 0;
	const x = sideways ? from + (from > 0 ? window.innerWidth - box.left : -box.right) : 0;
	const y = sideways ? 0 : fling ? -box.bottom : window.innerHeight - box.top;
	return {
		duration: skip ? 0 : ms(CARD_OUT),
		easing: fling ? cubicOut : cubicIn,
		// Svelte runs an outro from t = 1 to 0, eased: u is the way already gone.
		css: (_t: number, u: number) => `translate: ${from + (x - from) * u}px ${y * u}px`
	};
};

/** Out transition for a native <dialog> that Svelte removes: closes it and keeps it until the CSS exit has run. */
export const dialogOut = (node: HTMLDialogElement) => {
	if (node.open) {
		// The owner already knows; its onclose would run a second time.
		node.addEventListener('close', (e) => e.stopImmediatePropagation(), { capture: true, once: true });
		node.close();
	}
	return { duration: ms(CARD_OUT + SCRIM) };
};
