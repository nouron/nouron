// Finds the names of buildings, knowledge, ships and advisors in a text, so every place shows them alike
// (`.kind-name` in controls.css). The names come from the language file: a new building is found by itself.
export type Part = { text: string; kind?: 'building' | 'research' | 'ship' | 'personell' };

const KINDS: Record<string, NonNullable<Part['kind']>> = {
	building: 'building',
	knowledge: 'research',
	ship: 'ship',
	techs: 'personell'
};
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `lab` is the short word for the lab, which many texts use. */
export function mentionFinder(names: Record<string, unknown>, lab: string) {
	const kinds = new Map<string, NonNullable<Part['kind']>>([[lab, 'building']]);
	for (const [key, name] of Object.entries(names)) {
		const [, area] = /^(building|knowledge|ship|techs)_[a-zA-Z]+$/.exec(key) ?? [];
		const kind = KINDS[area ?? ''];
		if (kind && typeof name === 'string') kinds.set(name, kind);
	}
	const longestFirst = [...kinds.keys()].sort((a, b) => b.length - a.length).map(escape);
	// Endings of both languages (des Hangars, Drohnen); no compounds (Cantina-Angebote, Hangarbucht).
	const pattern = new RegExp(`(?<![\\p{L}-])(${longestFirst.join('|')})(?:es|en|s|n|e)?(?![\\p{L}-])`, 'gu');

	/** `except`: title of the card the text stands on; its own name needs no mark there. */
	return (text: string, except = ''): Part[] => {
		const parts: Part[] = [];
		let end = 0;
		for (const match of text.matchAll(pattern)) {
			const kind = kinds.get(match[1] ?? '');
			if (!kind || except.includes(match[1] ?? '')) continue;
			if (match.index > end) parts.push({ text: text.slice(end, match.index) });
			parts.push({ text: match[0], kind });
			end = match.index + match[0].length;
		}
		if (end < text.length) parts.push({ text: text.slice(end) });
		return parts;
	};
}
