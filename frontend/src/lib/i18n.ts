// The texts of game/src/data/lang, loaded once per page load.
import { mentionFinder } from './mentions.ts';
export type { Part } from './mentions.ts';

let dict: Record<string, unknown> = {};
let find = mentionFinder({}, '');

const KEY = 'nouron.locale';
/** Language of the loaded texts: the player's last known setting (also before login), else German. */
export const locale = localStorage.getItem(KEY) ?? 'de';

export async function loadLocale(lang = locale): Promise<void> {
	dict = await (await import('#lib/local.js')).loadTexts(lang);
	find = mentionFinder(dict.techtree as Record<string, unknown>, t('colony.nav_techtree'));
}

/** Switch to the player's language: texts are read once per render, so reload the app. */
export function useLocale(lang: string): void {
	if (lang === locale) return;
	localStorage.setItem(KEY, lang);
	location.reload();
}

/** Laravel-style lookup: t('techtree.status_built'), placeholders as `:name`. Unknown keys return the key. */
export function t(key: string, replace: Record<string, string | number> = {}): string {
	const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], dict);
	let text = typeof value === 'string' ? value : key;
	for (const [name, v] of Object.entries(replace)) text = text.replaceAll(`:${name}`, String(v));
	return text;
}

/** The quotes a run can open with. */
export const quotes = () => Object.values((dict.quotes ?? {}) as Record<string, { text: string; source: string }>);

/** A text cut at the names of buildings, knowledge, ships and advisors. */
export const mentions = (text: string, except?: string) => find(text, except);

/** Translated role of a cantina figure; other labels (e.g. the merchant's "until Sol …") pass through. */
export function characterRole(slug: string, fallback: string): string {
	const key = `characters.role_${slug}`;
	const text = t(key);
	return text === key ? fallback : text;
}
