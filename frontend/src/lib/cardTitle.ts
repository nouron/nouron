const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const roman = (n: number) => ROMAN[n - 1] ?? String(n);

/** The name on a card: "Name | 1", or "Name I – Tier" for buildings that have named tiers. */
export function cardTitle(name: string, level: number, tierLabel: string | null = null): string {
	if (level <= 0) return name;
	return tierLabel ? `${name} ${roman(level)} – ${tierLabel}` : `${name} |\u00a0${level}`;
}
