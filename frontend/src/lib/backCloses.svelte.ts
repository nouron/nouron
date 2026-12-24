// The phone's back button closes what lies open (card, sub-navigation, popup) before it leaves the screen.
// Every open layer owns one shallow history entry; page.state.layers says how many layers an entry stands for.
// Only the numbers are kept in step, so it does not matter in which order one layer closes and the next one opens.
import { untrack } from 'svelte';
import { beforeNavigate, goto, pushState } from '$app/navigation';
import { page } from '$app/state';

type Layer = { close: () => void };
/** Open layers, topmost last. */
let layers: Layer[] = [];
/** Layers the current history entry stands for. A reload starts on that entry with nothing open, hence the copy. */
const KEPT = 'nouron.layers';
let depth = history.state ? Number(sessionStorage.getItem(KEPT)) : 0;
/** An own step through the history is on its way; the next one waits for it. */
let stepping = false;
/** Screen to open once the entries of the open layers are gone. */
let target: URL | null = null;

function setDepth(n: number) {
	depth = n;
	sessionStorage.setItem(KEPT, String(n));
}

async function sync() {
	const goal = target ? 0 : layers.length;
	if (stepping || goal === depth) return;
	stepping = true;
	if (goal < depth) return history.go(goal - depth); // arrive() goes on from there
	setDepth(depth + 1);
	await pushState('', { ...page.state, layers: depth });
	stepping = false;
	void sync();
}
// After all handlers of the same tap: one layer closing and another opening then need no step at all.
const settle = () => setTimeout(sync);

/** The history stands on an entry for `to` layers: after an own step, the back button or a page change. */
function arrive(to: number) {
	const own = stepping;
	if (own && to === depth) return; // the entry just pushed
	setDepth(to);
	stepping = false;
	if (!own) {
		target = null;
		while (layers.length > depth) layers.pop()?.close();
	}
	settle();
	if (!target || depth > 0) return;
	const done = () => {
		target = null;
		settle();
	};
	goto(target).then(done, done);
}

/** Closes the layer with the back button while `isOpen()`; call it in the component that owns the layer. */
export function backCloses(isOpen: () => boolean, close: () => void) {
	const open = $derived(isOpen());
	$effect(() => {
		if (!open) return;
		const layer = { close };
		layers.push(layer);
		settle();
		return () => {
			layers = layers.filter((l) => l !== layer);
			settle();
		};
	});
}

/** Once, in the root layout. */
export function watchBack() {
	settle(); // reloaded with something open
	beforeNavigate((nav) => {
		if (nav.willUnload || nav.type === 'popstate' || !nav.to || (depth === 0 && !stepping)) return;
		// First back to the entry of the screen itself: a new one on top of a layer's entry would cost an extra press later.
		nav.cancel();
		// The tile of the current screen only closes what lies over it.
		if (nav.to.url.href === nav.from?.url.href) return [...layers].reverse().forEach((l) => l.close());
		target = nav.to.url;
		settle();
	});
	let first = true;
	$effect(() => {
		const to = page.state.layers ?? 0;
		if (!first) untrack(() => arrive(to));
		first = false;
	});
}
