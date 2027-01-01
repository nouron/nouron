import '#lib/styles/carousel.css';

// Card carousel: swipe with drag-to-peek,
// arrow keys and arrow buttons; one card centred, its neighbours peeking in. The Cantina pages through its picture with it (gapPx 0).
export class Carousel {
	index = $state(0);
	count = $state(0);
	mobile = $state(false);
	#startX = 0;
	#startY = 0;
	#dx = $state(0);
	#dragging = $state(false);

	constructor(
		count: number,
		private opts: { breakpoint: number; swipeMin: number; gapPx: number } = {
			breakpoint: Infinity, // slides at every width
			swipeMin: 40,
			gapPx: 16
		}
	) {
		this.count = count;
	}

	prev = () => {
		if (this.index > 0) this.index--;
	};
	next = () => {
		if (this.index < this.count - 1) this.index++;
	};
	goTo = (i: number) => {
		this.index = Math.max(0, Math.min(this.count - 1, i));
	};

	/** Svelte attachment around the track: tracks the breakpoint, arrow keys and the focus. */
	attach = (root: HTMLElement) => {
		const resize = () => (this.mobile = window.innerWidth < this.opts.breakpoint);
		const key = (e: KeyboardEvent) => {
			if (e.target instanceof HTMLInputElement) return; // there the arrows move the cursor
			if (e.key === 'ArrowRight') this.next();
			if (e.key === 'ArrowLeft') this.prev();
		};
		// Tabbing into a neighbour card brings it to the middle. Not on a click: the button would slide away from under it.
		const focus = (e: FocusEvent) => {
			const el = e.target as HTMLElement;
			const track = el.closest('.carousel-track');
			if (!this.mobile || !track || !el.matches(':focus-visible')) return;
			const i = [...track.querySelectorAll(':scope > [class*="-card"]')].findIndex((card) => card.contains(el));
			if (i >= 0) this.goTo(i); // a card's own dialog may stand beside it in the track
		};
		resize();
		root.addEventListener('focusin', focus);
		window.addEventListener('resize', resize);
		window.addEventListener('keydown', key);
		return () => {
			root.removeEventListener('focusin', focus);
			window.removeEventListener('resize', resize);
			window.removeEventListener('keydown', key);
		};
	};

	get trackStyle(): string {
		if (!this.mobile) return '';
		// --slide-w is the width of one card (carousel.css); the track's padding centres the first one.
		const drag = this.#dragging ? this.#dx : 0;
		return `transform: translateX(calc(${-this.index} * (var(--slide-w) + ${this.opts.gapPx}px) + ${drag}px))` + (this.#dragging ? '; transition: transform 0s' : '');
	}

	/** For a room picture behind the cards: 0 at the first card, 1 at the last, following the finger. */
	get roomStyle(): string {
		const pos = this.index - (this.#dragging ? this.#dx / window.innerWidth : 0);
		const p = Math.max(0, Math.min(1, pos / Math.max(1, this.count - 1)));
		return `--room-pos: ${p}` + (this.#dragging ? '; transition: transform 0s' : '');
	}

	touchstart = (e: TouchEvent) => {
		this.#startX = e.touches[0].clientX;
		this.#startY = e.touches[0].clientY;
		this.#dx = 0;
		this.#dragging = true;
	};

	touchmove = (e: TouchEvent) => {
		if (!this.#dragging) return;
		const dx = e.touches[0].clientX - this.#startX;
		const dy = e.touches[0].clientY - this.#startY;
		// Vertical scroll wins: cancel the drag.
		if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
			this.#dragging = false;
			this.#dx = 0;
			return;
		}
		// Rubber band at the edges.
		const edge = (this.index === 0 && dx > 0) || (this.index === this.count - 1 && dx < 0);
		this.#dx = edge ? dx * 0.25 : dx;
	};

	touchend = (e: TouchEvent) => {
		if (!this.#dragging) return;
		this.#dragging = false;
		this.#dx = 0;
		const dx = e.changedTouches[0].clientX - this.#startX;
		const dy = e.changedTouches[0].clientY - this.#startY;
		if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > this.opts.swipeMin) {
			if (dx < 0) this.next();
			else this.prev();
		}
	};
}
