import { loadLocale } from '#lib/i18n.ts';

// SPA only: no server rendering, the save game lives in the browser.
export const ssr = false;

export async function load() {
	await loadLocale();
}
