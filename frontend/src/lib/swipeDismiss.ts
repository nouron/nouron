// Touch swipe that dismisses a floating card (MobileSheet, cantina dialog): sideways, or up when nothing under the
// finger could scroll further at the start of the swipe. A short swipe springs back. Plain touch events, so vertical
// scrolling stays with the browser.

/** True while an element between the touched one and the card can still scroll down (so an upward swipe means scrolling). */
function canScrollDown(target: EventTarget | null, card: EventTarget | null): boolean {
	for (let el = target as Element | null; el; el = el.parentElement) {
		if (el.scrollHeight - el.clientHeight - el.scrollTop >= 2 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
		if (el === card) break;
	}
	return false;
}

export function swipeDismiss(opts: { enabled: () => boolean; onDrag: (dx: number) => void; onDismiss: () => void }) {
	let startX = 0;
	let startY = 0;
	let axis: 'x' | 'y' | null = null;
	let tracking = false;
	let upCloses = false;

	const end = () => {
		tracking = false;
		axis = null;
		opts.onDrag(0);
	};

	return {
		touchstart(e: TouchEvent) {
			tracking = opts.enabled() && e.touches.length === 1;
			if (!tracking) return;
			startX = e.touches[0].clientX;
			startY = e.touches[0].clientY;
			axis = null;
			upCloses = !canScrollDown(e.target, e.currentTarget);
		},
		touchmove(e: TouchEvent) {
			if (!tracking || e.touches.length !== 1) return;
			const dx = e.touches[0].clientX - startX;
			const dy = e.touches[0].clientY - startY;
			if (!axis && Math.max(Math.abs(dx), Math.abs(dy)) > 10) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
			if (axis === 'x') opts.onDrag(dx);
		},
		touchend(e: TouchEvent) {
			if (!tracking) return;
			const dx = e.changedTouches[0].clientX - startX;
			const dy = e.changedTouches[0].clientY - startY;
			const dismiss = (axis === 'x' && Math.abs(dx) > 90) || (axis === 'y' && dy < -90 && upCloses);
			end();
			if (dismiss) opts.onDismiss();
		},
		touchcancel: end
	};
}
