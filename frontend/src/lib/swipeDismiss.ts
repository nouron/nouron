// Touch swipe that dismisses a floating card (MobileSheet, cantina dialog): sideways, or up when nothing under the
// finger could scroll further at the start of the swipe. A short swipe springs back. Plain touch events, so vertical
// scrolling stays with the browser.

/** True when an element between the touched one and the card can still scroll down (an upward swipe means scrolling),
 *  or scrolls sideways at all (a row of tabs). */
function canScroll(axis: 'x' | 'y', target: EventTarget | null, card: EventTarget | null): boolean {
	for (let el = target as Element | null; el; el = el.parentElement) {
		const rest = axis === 'x' ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight - el.scrollTop;
		const style = getComputedStyle(el);
		if (rest >= 2 && /auto|scroll/.test(axis === 'x' ? style.overflowX : style.overflowY)) return true;
		if (el === card) break;
	}
	return false;
}

export function swipeDismiss(opts: { enabled: () => boolean; onDrag: (dx: number) => void; onDismiss: (dx: number, dy: number) => void }) {
	let startX = 0;
	let startY = 0;
	let axis: 'x' | 'y' | null = null;
	let tracking = false;
	let upCloses = false;
	let sideCloses = false;

	const end = () => {
		tracking = false;
		axis = null;
		opts.onDrag(0);
	};

	return {
		touchstart(e: TouchEvent) {
			// A dialog opened from the card lies in it, but is not the card.
			const inDialog = (e.target as Element).closest('dialog') !== null;
			tracking = opts.enabled() && e.touches.length === 1 && !inDialog;
			if (!tracking) return;
			startX = e.touches[0].clientX;
			startY = e.touches[0].clientY;
			axis = null;
			upCloses = !canScroll('y', e.target, e.currentTarget);
			sideCloses = !canScroll('x', e.target, e.currentTarget);
		},
		touchmove(e: TouchEvent) {
			if (!tracking || e.touches.length !== 1) return;
			const dx = e.touches[0].clientX - startX;
			const dy = e.touches[0].clientY - startY;
			if (!axis && Math.max(Math.abs(dx), Math.abs(dy)) > 10) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
			if (axis === 'x' && sideCloses) opts.onDrag(dx);
		},
		touchend(e: TouchEvent) {
			if (!tracking) return;
			const dx = e.changedTouches[0].clientX - startX;
			const dy = e.changedTouches[0].clientY - startY;
			const dismiss = (axis === 'x' && Math.abs(dx) > 90 && sideCloses) || (axis === 'y' && dy < -90 && upCloses);
			// A dismissed card keeps its place under the finger; cardMotion.ts carries it off from there.
			if (!dismiss) return end();
			tracking = false;
			opts.onDismiss(axis === 'x' ? dx : 0, axis === 'y' ? dy : 0);
		},
		touchcancel: end
	};
}
