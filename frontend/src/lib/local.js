// Offline build (VITE_LOCAL=1): the game core in ../game answers instead of Laravel.
// Plain JS with local.d.ts beside it: svelte-check must not need game/node_modules. Other builds get local-stub.js.
import { createLocalApi } from '../../../game/src/api/index.ts';
import { routes } from '../../../game/src/api/routes.ts';
import { indexedDbSessionStore } from '../../../game/src/browser/sessionStore.ts';

export async function loadTexts(lang) {
	const file =
		lang === 'en'
			? await import('../../../game/src/data/lang/en.json')
			: await import('../../../game/src/data/lang/de.json');
	return file.default;
}

let api = null;

export function localApi(lang) {
	return (api ??= loadTexts(lang).then((texts) =>
		createLocalApi(
			{
				store: indexedDbSessionStore(),
				texts,
				newSeed: () => crypto.getRandomValues(new Uint32Array(1))[0],
				today: () =>
					new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
			},
			routes
		)
	));
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
// The savegame lives in IndexedDB; ask the browser not to evict it when space runs short.
navigator.storage?.persist?.();
